import {
  Contract,
  Keypair,
  Operation,
  StrKey,
  Transaction,
  TransactionBuilder,
  rpc,
  xdr,
} from '@stellar/stellar-sdk'
import { addressArg, u32 } from './codec'
import { TorchError, assertContractAddress, toTorchError } from './errors'
import { bytesToHex } from './format'
import { readContractTtl } from './ttl'
import type {
  ExtendResult,
  Network,
  Policy,
  PreparedTx,
  SubmitResult,
  WalletSigner,
} from './types'
import { MAX_EXTEND, MIN_THRESHOLD } from './types'

const BASE_FEE = '100'
const POLL_TIMEOUT_MS = 30_000
const POLL_INTERVAL_MS = 1_000

type PreparedTransaction = Awaited<ReturnType<rpc.Server['prepareTransaction']>>

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function contractIdOf(tx: Transaction): string | null {
  const [operation] = tx.operations
  if (!operation || operation.type !== 'invokeHostFunction') return null
  const fn = operation.func
  if (fn.type !== 'hostFunctionTypeInvokeContract') return null
  const address = fn.invokeContract.contractAddress
  if (address.type !== 'scAddressTypeContract') return null
  return StrKey.encodeContract(address.contractId.toBytes())
}

function parseTransaction(xdrString: string, networkPassphrase: string): Transaction {
  let parsed: ReturnType<typeof TransactionBuilder.fromXDR>
  try {
    parsed = TransactionBuilder.fromXDR(xdrString, networkPassphrase)
  } catch (error) {
    throw new TorchError('The signed transaction could not be parsed for this network.', {
      kind: 'validation',
      raw: error instanceof Error ? error.message : String(error),
      cause: error,
    })
  }
  if (!(parsed instanceof Transaction)) {
    throw new TorchError('Fee-bump transactions are not accepted by this dashboard.', {
      kind: 'validation',
      raw: 'fee-bump envelope',
    })
  }
  return parsed
}

/** Validate a prepared/signed transaction against this deployment before submitting. */
export function assertTransactionMatchesNetwork(
  xdrString: string,
  network: Network,
): Transaction {
  const tx = parseTransaction(xdrString, network.networkPassphrase)
  if (tx.operations.length !== 1) {
    throw new TorchError('The transaction must contain exactly one operation.', {
      kind: 'validation',
      raw: `operations=${tx.operations.length}`,
    })
  }
  const invoked = contractIdOf(tx)
  if (invoked !== network.contractId) {
    throw new TorchError('The transaction does not target the configured Torch registry.', {
      kind: 'validation',
      raw: `invoked=${invoked ?? 'none'}`,
    })
  }
  return tx
}

async function sendAndPoll(
  server: rpc.Server,
  tx: Transaction,
): Promise<{ hash: string; status: 'SUCCESS' | 'FAILED' | 'PENDING'; ledger?: number }> {
  const hash = bytesToHex(tx.hash())
  let sent: Awaited<ReturnType<rpc.Server['sendTransaction']>>
  try {
    sent = await server.sendTransaction(tx)
  } catch (error) {
    throw toTorchError(error)
  }
  if (sent.status === 'ERROR') {
    throw toTorchError(sent.errorResult?.toXDR('base64') ?? 'The RPC rejected the transaction.')
  }

  const deadline = Date.now() + POLL_TIMEOUT_MS
  let lastStatus: rpc.Api.GetTransactionResponse | null = null
  while (Date.now() < deadline) {
    try {
      lastStatus = await server.getTransaction(hash)
    } catch {
      // Transient poll failure: keep polling until the deadline.
    }
    if (
      lastStatus?.status === rpc.Api.GetTransactionStatus.SUCCESS
    ) {
      return { hash, status: 'SUCCESS', ledger: lastStatus.ledger }
    }
    if (lastStatus?.status === rpc.Api.GetTransactionStatus.FAILED) {
      return { hash, status: 'FAILED' }
    }
    await sleep(POLL_INTERVAL_MS)
  }
  return { hash, status: 'PENDING' }
}

async function signTransaction(
  server: rpc.Server,
  networkPassphrase: string,
  tx: Transaction,
  signer: Keypair | WalletSigner,
): Promise<Transaction> {
  if (signer instanceof Keypair) {
    tx.sign(signer)
    return tx
  }
  const signed = await signer.signTransaction(tx.toXDR(), {
    networkPassphrase,
    address: signer.publicKey,
  })
  return parseTransaction(signed, networkPassphrase)
}

/**
 * Extend the instance and code entries to an absolute floor of `extendTo`
 * ledgers from the current ledger. `ExtendFootprintTTLOp` is a floor, not an
 * increment, so the policy's `extend_to` is passed through unchanged.
 */
export async function extendContractTtl(args: {
  server: rpc.Server
  networkPassphrase: string
  signer: Keypair | WalletSigner
  target: string
  extendTo: number
}): Promise<ExtendResult> {
  const { server, signer, target, extendTo } = args
  assertContractAddress(target)
  if (!Number.isInteger(extendTo) || extendTo < 1 || extendTo > MAX_EXTEND) {
    throw new TorchError(`extendTo must be between 1 and ${MAX_EXTEND} ledgers.`, {
      kind: 'validation',
      raw: `extendTo=${String(extendTo)}`,
    })
  }

  const ttl = await readContractTtl(server, target)
  if (ttl.instance === null) {
    throw new TorchError(
      'No live instance found. The target is archived or is not a contract; Torch cannot restore it.',
      { kind: 'validation', raw: `target=${target}` },
    )
  }
  if (ttl.archived) {
    throw new TorchError(
      'The target has no live Wasm code entry. Torch extends TTLs; it does not restore archived contracts.',
      { kind: 'validation', raw: `target=${target} code=${String(ttl.codeLiveUntil)}` },
    )
  }
  const remaining = ttl.effectiveRemaining
  if (remaining === null) {
    throw new TorchError('The target TTL could not be read; nothing was submitted.', {
      kind: 'network',
      raw: `target=${target}`,
    })
  }
  if (remaining >= extendTo) {
    return { status: 'already', remaining }
  }

  const publicKey = signer instanceof Keypair ? signer.publicKey() : signer.publicKey
  const account = await server.getAccount(publicKey)

  const instanceKey = new Contract(target).getFootprint()
  const readOnly: xdr.LedgerKey[] = [instanceKey]
  if (ttl.wasmHash) {
    const hash = Uint8Array.from(
      ttl.wasmHash.match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [],
    )
    readOnly.push(xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash })))
  }

  const op = Operation.extendFootprintTtl({ extendTo })
  const sorobanData = new xdr.SorobanTransactionData({
    ext: xdr.SorobanTransactionDataExt.v0(),
    resources: new xdr.SorobanResources({
      footprint: new xdr.LedgerFootprint({ readOnly, readWrite: [] }),
      instructions: 0,
      diskReadBytes: 0,
      writeBytes: 0,
    }),
    resourceFee: 0n,
  })
  let tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: args.networkPassphrase,
  })
    .addOperation(op)
    .setSorobanData(sorobanData)
    .setTimeout(120)
    .build()

  let prepared: PreparedTransaction
  try {
    prepared = await server.prepareTransaction(tx)
  } catch (error) {
    const decoded = toTorchError(error)
    if (/extendTo|extend to|maximum|maxEntryTTL|ttl/i.test(decoded.raw)) {
      throw new TorchError(
        `The network refused extendTo=${extendTo}. This is likely above the current maxEntryTtl; the policy was not changed.`,
        { kind: 'contract', raw: decoded.raw, cause: error },
      )
    }
    throw decoded
  }
  tx = prepared as Transaction

  const signed = await signTransaction(server, args.networkPassphrase, tx, signer)
  const result = await sendAndPoll(server, signed)
  if (result.status !== 'SUCCESS') {
    throw new TorchError(
      result.status === 'FAILED'
        ? 'The extension transaction failed.'
        : `Extension status is unknown after 30s. Check hash ${result.hash} on the explorer.`,
      { kind: 'network', raw: `hash=${result.hash} status=${result.status}` },
    )
  }
  return { status: 'extended', hash: result.hash, ledger: result.ledger ?? 0 }
}

async function buildInvoke(args: {
  server: rpc.Server
  network: Network
  owner: string
  method: string
  callArgs: xdr.ScVal[]
  summary: string
}): Promise<PreparedTx> {
  const account = await args.server.getAccount(args.owner)
  const op = new Contract(args.network.contractId).call(args.method, ...args.callArgs)
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: args.network.networkPassphrase,
  })
    .addOperation(op)
    .setTimeout(120)
    .build()

  let prepared: PreparedTransaction
  try {
    prepared = await args.server.prepareTransaction(tx)
  } catch (error) {
    // Simulation rejected it. The wallet must never be opened for this.
    throw toTorchError(error)
  }
  return { xdr: prepared.toXDR(), fee: prepared.fee, summary: args.summary }
}

export async function buildRegister(args: {
  server: rpc.Server
  network: Network
  owner: string
  target: string
  threshold: number
  extendTo: number
}): Promise<PreparedTx> {
  assertContractAddress(args.target)
  if (!Number.isInteger(args.threshold) || args.threshold < MIN_THRESHOLD) {
    throw new TorchError(`Threshold must be at least ${MIN_THRESHOLD} ledgers.`, {
      kind: 'validation',
      raw: `threshold=${String(args.threshold)}`,
    })
  }
  if (args.extendTo <= args.threshold || args.extendTo > MAX_EXTEND) {
    throw new TorchError(`extend_to must be greater than threshold and at most ${MAX_EXTEND}.`, {
      kind: 'validation',
      raw: `extendTo=${String(args.extendTo)}`,
    })
  }
  return buildInvoke({
    ...args,
    method: 'register',
    callArgs: [
      addressArg(args.owner),
      addressArg(args.target),
      u32(args.threshold, 'threshold'),
      u32(args.extendTo, 'extendTo'),
    ],
    summary: `Register policy for ${args.target}: act at ${args.threshold} ledgers, extend to ${args.extendTo}.`,
  })
}

export async function buildUpdate(args: {
  server: rpc.Server
  network: Network
  owner: string
  policy: Policy
  threshold: number
  extendTo: number
}): Promise<PreparedTx> {
  if (args.extendTo <= args.threshold || args.extendTo > MAX_EXTEND) {
    throw new TorchError(`extend_to must be greater than threshold and at most ${MAX_EXTEND}.`, {
      kind: 'validation',
      raw: `extendTo=${String(args.extendTo)}`,
    })
  }
  return buildInvoke({
    server: args.server,
    network: args.network,
    owner: args.owner,
    method: 'update',
    callArgs: [
      u32(args.policy.id, 'id'),
      u32(args.threshold, 'threshold'),
      u32(args.extendTo, 'extendTo'),
    ],
    summary: `Update policy #${args.policy.id} to threshold ${args.threshold}, extend to ${args.extendTo}.`,
  })
}

export async function buildSetActive(args: {
  server: rpc.Server
  network: Network
  owner: string
  policy: Policy
  active: boolean
}): Promise<PreparedTx> {
  const method = args.active ? 'resume' : 'pause'
  return buildInvoke({
    server: args.server,
    network: args.network,
    owner: args.owner,
    method,
    callArgs: [u32(args.policy.id, 'id')],
    summary: `${args.active ? 'Resume' : 'Pause'} policy #${args.policy.id}.`,
  })
}

export async function buildRemove(args: {
  server: rpc.Server
  network: Network
  owner: string
  policy: Policy
}): Promise<PreparedTx> {
  return buildInvoke({
    server: args.server,
    network: args.network,
    owner: args.owner,
    method: 'remove',
    callArgs: [u32(args.policy.id, 'id')],
    summary: `Remove policy #${args.policy.id} permanently. Its id is never reused.`,
  })
}

/**
 * Keeper-only report. Records the ledger in which the extension transaction
 * closed. A report is a signed operational claim, not proof of extension.
 */
export async function reportExtension(args: {
  server: rpc.Server
  network: Network
  signer: Keypair
  id: number
  ledger: number
}): Promise<{ hash: string; ledger: number }> {
  const account = await args.server.getAccount(args.signer.publicKey())
  const op = new Contract(args.network.contractId).call(
    'report',
    u32(args.id, 'id'),
    u32(args.ledger, 'ledger'),
  )
  let tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: args.network.networkPassphrase,
  })
    .addOperation(op)
    .setTimeout(120)
    .build()

  try {
    tx = (await args.server.prepareTransaction(tx)) as Transaction
  } catch (error) {
    throw toTorchError(error)
  }
  tx.sign(args.signer)
  const result = await sendAndPoll(args.server, tx)
  if (result.status !== 'SUCCESS') {
    throw new TorchError(
      result.status === 'FAILED'
        ? 'The keeper report transaction failed.'
        : `Report status unknown after 30s. Check hash ${result.hash}.`,
      { kind: 'network', raw: `hash=${result.hash} status=${result.status}` },
    )
  }
  return { hash: result.hash, ledger: result.ledger ?? args.ledger }
}

/** Submit a signed XDR and poll for a terminal result. Never shows success early. */
export async function submitSigned(args: {
  server: rpc.Server
  networkPassphrase: string
  network: Network
  xdr: string
}): Promise<SubmitResult> {
  const tx = assertTransactionMatchesNetwork(args.xdr, args.network)
  return sendAndPoll(args.server, tx)
}
