/**
 * Application-facing types for the Torch registry.
 * The chain is the source of truth: nothing here is persisted locally.
 */

export type Network = {
  rpcUrl: string
  networkPassphrase: string
  contractId: string
}

export type WalletSigner = {
  publicKey: string
  signTransaction(
    xdr: string,
    opts: { networkPassphrase: string; address: string },
  ): Promise<string>
}

export type Policy = {
  id: number
  owner: string
  target: string
  threshold: number
  extendTo: number
  active: boolean
  registeredAt: number
  lastReported: number
}

export type EntryTtl = {
  liveUntilLedger: number
  remaining: number
  archived: boolean
}

export type ContractTtl = {
  target: string
  latestLedger: number
  instance: EntryTtl | null
  code: EntryTtl | null
  /** Flat aliases kept for the contract repo's developer guide examples. */
  instanceLiveUntil: number | null
  codeLiveUntil: number | null
  wasmHash: string | null
  effectiveRemaining: number | null
  /** True when no live instance exists or its code entry is archived. */
  archived: boolean
}

export type ExtendResult =
  | { status: 'already'; remaining: number }
  | { status: 'extended'; hash: string; ledger: number }

export type PreparedTx = { xdr: string; fee: string; summary: string }

export type SubmitResult = {
  hash: string
  status: 'SUCCESS' | 'FAILED' | 'PENDING'
  ledger?: number
}

/** Contract limits, copied deliberately and checked against the deployed ABI. */
export const MIN_THRESHOLD = 100
export const MAX_EXTEND = 3_110_400
export const MAX_POLICIES_PER_OWNER = 20
export const LIST_LIMIT_MAX = 50

/** Testnet ledgers close about every 5 seconds. Durations are approximate. */
export const SECONDS_PER_LEDGER = 5
