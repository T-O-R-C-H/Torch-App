/**
 * Manual testnet smoke test. Creates a throwaway funded account, registers a
 * throwaway policy, exercises every owner write, removes it, and checks the
 * absolute-floor extension path. Writes real transactions to Stellar testnet.
 *
 * Run: pnpm --filter @torch/indexer exec tsx scripts/testnet-smoke.ts
 */
import { Keypair, TransactionBuilder } from '@stellar/stellar-sdk'
import {
  buildRegister,
  buildRemove,
  buildSetActive,
  buildUpdate,
  extendContractTtl,
  readContractTtl,
  readCount,
  readPolicy,
  serverFor,
  submitSigned,
  TESTNET,
} from '@torch/sdk'

const server = serverFor(TESTNET)

async function submitPrepared(prepared: { xdr: string }, signer: Keypair) {
  const tx = TransactionBuilder.fromXDR(prepared.xdr, TESTNET.networkPassphrase)
  if (!('sign' in tx)) throw new Error('unexpected fee-bump envelope')
  tx.sign(signer)
  const result = await submitSigned({
    server,
    networkPassphrase: TESTNET.networkPassphrase,
    network: TESTNET,
    xdr: tx.toXDR(),
  })
  if (result.status !== 'SUCCESS') throw new Error(`submit status ${result.status}`)
  return result
}

async function main() {
  const keeper = Keypair.random()
  console.log('throwaway account', keeper.publicKey())
  const fund = await fetch(`https://friendbot.stellar.org?addr=${keeper.publicKey()}`)
  if (!fund.ok) throw new Error(`friendbot failed: ${fund.status}`)
  await server.getAccount(keeper.publicKey())

  const before = await readCount(server, TESTNET)
  const register = await buildRegister({
    server,
    network: TESTNET,
    owner: keeper.publicKey(),
    target: TESTNET.contractId,
    threshold: 150,
    extendTo: 500_000,
  })
  const registered = await submitPrepared(register, keeper)
  const id = (await readCount(server, TESTNET)) - 1
  if (id !== before) throw new Error(`expected id ${before}, got ${id}`)
  console.log('register', { id, hash: registered.hash, ledger: registered.ledger })

  const readBack = await readPolicy(server, TESTNET, id)
  if (readBack.owner !== keeper.publicKey() || readBack.threshold !== 150) {
    throw new Error('read-back mismatch')
  }
  console.log('read-back ok', readBack)

  const update = await buildUpdate({
    server,
    network: TESTNET,
    owner: keeper.publicKey(),
    policy: readBack,
    threshold: 200,
    extendTo: 600_000,
  })
  console.log('update', await submitPrepared(update, keeper))

  const paused = await buildSetActive({
    server,
    network: TESTNET,
    owner: keeper.publicKey(),
    policy: readBack,
    active: false,
  })
  const pausedTx = await submitPrepared(paused, keeper)
  if ((await readPolicy(server, TESTNET, id)).active) throw new Error('pause did not persist')
  console.log('pause', pausedTx)

  const resumed = await buildSetActive({
    server,
    network: TESTNET,
    owner: keeper.publicKey(),
    policy: readBack,
    active: true,
  })
  console.log('resume', await submitPrepared(resumed, keeper))

  const remove = await buildRemove({
    server,
    network: TESTNET,
    owner: keeper.publicKey(),
    policy: readBack,
  })
  console.log('remove', await submitPrepared(remove, keeper))
  const gone = await readPolicy(server, TESTNET, id).then(
    () => 'unexpectedly present',
    (error: Error) => error.message,
  )
  console.log('removed read-back:', gone)

  const ttl = await readContractTtl(server, TESTNET.contractId)
  const already = await extendContractTtl({
    server,
    networkPassphrase: TESTNET.networkPassphrase,
    signer: keeper,
    target: TESTNET.contractId,
    extendTo: 1,
  })
  console.log('extend pre-check', already)

  const target = Math.min(3_100_000, (ttl.effectiveRemaining ?? 0) + 10_000)
  const extended = await extendContractTtl({
    server,
    networkPassphrase: TESTNET.networkPassphrase,
    signer: keeper,
    target: TESTNET.contractId,
    extendTo: target,
  })
  console.log('extend', { requested: target, ...extended })
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
