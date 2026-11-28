import { Contract, StrKey, rpc, xdr } from '@stellar/stellar-sdk'
import { bytesToHex } from './format'
import { assertContractAddress } from './errors'
import type { ContractTtl, EntryTtl } from './types'

const MAX_KEYS_PER_REQUEST = 200

type ParsedEntry = { key?: xdr.LedgerKey; val?: xdr.LedgerEntryData; liveUntilLedgerSeq?: number }

export function entryTtlAt(
  liveUntil: number | undefined,
  latestLedger: number,
): EntryTtl | null {
  if (typeof liveUntil !== 'number') return null
  const remaining = Math.max(0, liveUntil - latestLedger)
  return { liveUntilLedger: liveUntil, remaining, archived: liveUntil <= latestLedger }
}

/**
 * The shorter clock decides. A live instance with missing or archived code is
 * a dead contract: the effective value is 0, not the instance's remaining TTL.
 */
export function effectiveRemainingFor(
  instance: EntryTtl | null,
  code: EntryTtl | null,
  hasWasm: boolean,
): number | null {
  if (!instance) return null
  if (!hasWasm) return instance.remaining
  if (!code) return 0
  return Math.min(instance.remaining, code.remaining)
}

function wasmHashFor(entry: ParsedEntry): string | null {
  const data = entry.val
  if (!data || data.type !== 'contractData') return null
  const val = data.contractData.val
  if (val.type !== 'scvContractInstance') return null
  const executable = val.instance.executable
  if (executable.type !== 'contractExecutableWasm') return null
  return bytesToHex(executable.wasmHash.toBytes())
}

function codeKey(hashHex: string): xdr.LedgerKey {
  const hash = Uint8Array.from(hashHex.match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [])
  return xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash }))
}

async function getEntries(
  server: rpc.Server,
  keys: xdr.LedgerKey[],
): Promise<{ entries: ParsedEntry[]; latestLedger: number }> {
  if (keys.length === 0) return { entries: [], latestLedger: (await server.getLatestLedger()).sequence }
  const response = await server.getLedgerEntries(...keys)
  return { entries: response.entries as ParsedEntry[], latestLedger: response.latestLedger }
}

function emptyTtl(target: string, latestLedger: number): ContractTtl {
  return {
    target,
    latestLedger,
    instance: null,
    code: null,
    instanceLiveUntil: null,
    codeLiveUntil: null,
    wasmHash: null,
    effectiveRemaining: null,
    archived: true,
  }
}

/**
 * Inspect both of a contract's clocks. The shorter one decides when it dies.
 * Missing instance = no live contract; missing/archived code = dead contract
 * even if the instance is live.
 */
export async function readContractTtls(
  server: rpc.Server,
  targets: string[],
): Promise<ContractTtl[]> {
  const unique = [...new Set(targets)]
  unique.forEach(assertContractAddress)
  if (unique.length === 0) return []

  const { sequence: latestLedger } = await server.getLatestLedger()

  const instanceKeys: xdr.LedgerKey[] = []
  const instanceIndex: number[] = []
  unique.forEach((target, index) => {
    try {
      instanceKeys.push(new Contract(target).getFootprint())
      instanceIndex.push(index)
    } catch {
      instanceIndex.push(-1)
    }
  })

  const results = new Map<string, ContractTtl>()
  const hashes = new Set<string>()

  for (let start = 0; start < instanceKeys.length; start += MAX_KEYS_PER_REQUEST) {
    const batch = instanceKeys.slice(start, start + MAX_KEYS_PER_REQUEST)
    const { entries } = await getEntries(server, batch)
    const byKey = new Map(entries.map((entry) => [entry.key?.toXDR('base64') ?? '', entry]))

    batch.forEach((key, offset) => {
      const index = instanceIndex[start + offset]
      if (index === undefined || index < 0) return
      const target = unique[index]
      if (!target) return
      const entry = byKey.get(key.toXDR('base64'))
      if (!entry) {
        results.set(target, emptyTtl(target, latestLedger))
        return
      }
      const instance = entryTtlAt(entry.liveUntilLedgerSeq, latestLedger)
      const hash = wasmHashFor(entry)
      if (hash) hashes.add(hash)
      results.set(target, {
        target,
        latestLedger,
        instance,
        code: null,
        instanceLiveUntil: instance?.liveUntilLedger ?? null,
        codeLiveUntil: null,
        wasmHash: hash,
        effectiveRemaining: null,
        archived: instance === null || instance.archived,
      })
    })
  }

  const hashList = [...hashes]
  const codeEntries = new Map<string, ParsedEntry>()
  for (let start = 0; start < hashList.length; start += MAX_KEYS_PER_REQUEST) {
    const batch = hashList.slice(start, start + MAX_KEYS_PER_REQUEST)
    const { entries } = await getEntries(server, batch.map(codeKey))
    for (const entry of entries) {
      if (entry.val?.type === 'contractCode') {
        codeEntries.set(bytesToHex(entry.val.contractCode.hash.toBytes()), entry)
      }
    }
  }

  for (const ttl of results.values()) {
    if (!ttl.wasmHash) {
      // No Wasm (e.g. a Stellar Asset Contract): the instance clock is the contract.
      ttl.effectiveRemaining = effectiveRemainingFor(ttl.instance, null, false)
      ttl.archived = ttl.instance === null || ttl.instance.archived
      continue
    }
    const entry = codeEntries.get(ttl.wasmHash)
    const code = entry ? entryTtlAt(entry.liveUntilLedgerSeq, latestLedger) : null
    ttl.code = code
    ttl.codeLiveUntil = code?.liveUntilLedger ?? null
    ttl.effectiveRemaining = effectiveRemainingFor(ttl.instance, code, true)
    ttl.archived = ttl.instance === null || ttl.instance.archived || code === null || code.archived
  }

  return unique.map((target) => results.get(target) ?? emptyTtl(target, latestLedger))
}

export async function readContractTtl(server: rpc.Server, target: string): Promise<ContractTtl> {
  const [ttl] = await readContractTtls(server, [target])
  if (!ttl) throw new Error('No TTL result')
  return ttl
}

export function remainingFor(ttl: ContractTtl): number | null {
  return ttl.effectiveRemaining
}

/** A contract address must be a 56-character C... StrKey. */
export function isContractAddress(value: string): boolean {
  return value.length === 56 && value.startsWith('C') && StrKey.isValidContract(value)
}
