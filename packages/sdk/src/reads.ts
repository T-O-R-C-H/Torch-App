import {
  Account,
  Contract,
  Keypair,
  TransactionBuilder,
  rpc,
  type xdr,
} from '@stellar/stellar-sdk'
import { addressArg, decodeNative, decodePolicy, decodePolicyList, u32 } from './codec'
import { assertAccountAddress, assertContractAddress, toTorchError } from './errors'
import type { Network, Policy } from './types'
import { LIST_LIMIT_MAX } from './types'

/**
 * A throwaway source account for read-only simulation. Reads cost nothing and
 * need no funded key. This key is derived from a fixed seed and is never used
 * to sign anything.
 */
const READ_SOURCE = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey()

const MAX_ATTEMPTS = 3

function isTransient(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /429|timeout|timed out|ECONN|ETIMEDOUT|fetch failed|50[0-9]|503|504/i.test(message)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Reads may retry transient RPC failures; submitted writes must not. */
export async function withRetry<T>(fn: () => Promise<T>, attempts = MAX_ATTEMPTS): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      if (attempt === attempts - 1 || !isTransient(error)) break
      const backoff = 250 * 2 ** attempt + Math.floor(Math.random() * 120)
      await sleep(backoff)
    }
  }
  throw toTorchError(lastError)
}

/**
 * Simulate a read. `page`/`limit` are passed through untouched: the contract
 * clamps limit into 1..=50 and returns an empty vector past the end.
 */
export async function simulateRead(
  server: rpc.Server,
  network: Network,
  method: string,
  args: xdr.ScVal[] = [],
): Promise<xdr.ScVal> {
  const contract = new Contract(network.contractId)
  const operation = contract.call(method, ...args)
  const tx = new TransactionBuilder(new Account(READ_SOURCE, '0'), {
    fee: '100',
    networkPassphrase: network.networkPassphrase,
  })
    .addOperation(operation)
    .setTimeout(30)
    .build()

  const response = await withRetry(() => server.simulateTransaction(tx))
  if (rpc.Api.isSimulationError(response)) {
    throw toTorchError(response.error)
  }
  if (!rpc.Api.isSimulationSuccess(response) || !response.result) {
    throw toTorchError(`Simulation of ${method} returned no result.`)
  }
  return response.result.retval
}

export async function readCount(server: rpc.Server, network: Network): Promise<number> {
  const value = decodeNative(await simulateRead(server, network, 'count'))
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw toTorchError('count() returned a non-integer value.')
  }
  return value
}

export async function readPolicy(
  server: rpc.Server,
  network: Network,
  id: number,
): Promise<Policy> {
  const value = decodeNative(await simulateRead(server, network, 'get', [u32(id, 'id')]))
  return decodePolicy(value)
}

/** Zero-indexed page. The contract clamps limit; this function does not. */
export async function readPolicies(
  server: rpc.Server,
  network: Network,
  page: number,
  limit = LIST_LIMIT_MAX,
): Promise<Policy[]> {
  const value = decodeNative(
    await simulateRead(server, network, 'list', [u32(page, 'page'), u32(limit, 'limit')]),
  )
  return decodePolicyList(value)
}

export async function readPoliciesByOwner(
  server: rpc.Server,
  network: Network,
  owner: string,
): Promise<Policy[]> {
  assertAccountAddress(owner)
  const value = decodeNative(
    await simulateRead(server, network, 'list_by_owner', [addressArg(owner)]),
  )
  return decodePolicyList(value)
}

export async function readAdmin(server: rpc.Server, network: Network): Promise<string> {
  const value = decodeNative(await simulateRead(server, network, 'admin'))
  if (typeof value !== 'string') throw toTorchError('admin() returned a non-address value.')
  return value
}

export async function readKeeper(server: rpc.Server, network: Network): Promise<string> {
  const value = decodeNative(await simulateRead(server, network, 'keeper'))
  if (typeof value !== 'string') throw toTorchError('keeper() returned a non-address value.')
  return value
}

/** Read every page up to `count`, tolerating holes left by removed policies. */
export async function readAllPolicies(
  server: rpc.Server,
  network: Network,
  options: { limit?: number; maxPages?: number } = {},
): Promise<Policy[]> {
  const limit = Math.min(Math.max(options.limit ?? LIST_LIMIT_MAX, 1), LIST_LIMIT_MAX)
  const maxPages = options.maxPages ?? 200
  const count = await readCount(server, network)
  const seen = new Map<number, Policy>()
  for (let page = 0; page < maxPages && page * limit < count; page++) {
    const rows = await readPolicies(server, network, page, limit)
    if (rows.length === 0) continue
    for (const policy of rows) seen.set(policy.id, policy)
  }
  return [...seen.values()].sort((a, b) => a.id - b.id)
}

export function assertTarget(target: string): void {
  assertContractAddress(target)
}
