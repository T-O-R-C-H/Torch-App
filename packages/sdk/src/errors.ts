import { StrKey } from '@stellar/stellar-sdk'
import type { Network } from './types'

/**
 * A decoded contract error. Never render `raw` as the primary UI message;
 * `describeError` produces the sentence and the raw text stays available.
 */
export class TorchError extends Error {
  readonly code: number | null
  readonly kind: 'contract' | 'auth' | 'network' | 'validation' | 'unknown'
  readonly raw: string

  constructor(message: string, opts: {
    code?: number | null
    kind?: TorchError['kind']
    raw?: string
    cause?: unknown
  } = {}) {
    super(message)
    this.name = 'TorchError'
    this.code = opts.code ?? null
    this.kind = opts.kind ?? 'unknown'
    this.raw = opts.raw ?? message
    if (opts.cause !== undefined) this.cause = opts.cause
  }
}

export const CONTRACT_ERRORS: Record<number, string> = {
  1: 'The registry is already initialized.',
  2: 'The registry is not initialized: no admin or keeper is set yet.',
  4: 'Policy not found. It was removed or never existed; ids are never reused.',
  5: 'Bounds are out of range: threshold must be at least 100 and extend_to must be greater than threshold.',
  7: 'extend_to is above the maximum of 3,110,400 ledgers.',
  9: "This owner already has 20 policies, the contract's limit.",
  10: 'The reported ledger is ahead of the current ledger.',
}

const RESERVED: Record<number, string> = {
  3: 'Unauthorized (reserved code; auth failures normally surface as host auth errors).',
  6: 'Target out of range (reserved code).',
  8: 'Limit out of range (reserved code; list clamps instead).',
}

/** Extract a contract error code from a host error string. */
export function extractContractCode(text: string): number | null {
  const match = /Error\(Contract,\s*#(\d+)\)/.exec(text)
  if (!match?.[1]) return null
  const code = Number(match[1])
  return Number.isInteger(code) ? code : null
}

export function isAuthError(text: string): boolean {
  return /Error\(Auth[,\s)]/.test(text) || /Error\(Auth,\s*ErrorCode/.test(text)
}

function messageFor(code: number): string {
  return CONTRACT_ERRORS[code] ?? RESERVED[code] ?? `The registry rejected the call with contract error #${code}.`
}

/** Turn any thrown value into a TorchError with a human sentence. */
export function toTorchError(error: unknown): TorchError {
  if (error instanceof TorchError) return error
  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : (() => {
            try {
              return JSON.stringify(error)
            } catch {
              return String(error)
            }
          })()

  if (isAuthError(raw)) {
    return new TorchError('The connected wallet is not authorized for this action.', {
      kind: 'auth',
      raw,
      cause: error,
    })
  }
  const code = extractContractCode(raw)
  if (code !== null) {
    return new TorchError(messageFor(code), { code, kind: 'contract', raw, cause: error })
  }
  if (/timeout|timed out|ECONN|fetch failed|network|429|5\d\d/i.test(raw)) {
    return new TorchError('The Stellar RPC could not be reached. Nothing was submitted.', {
      kind: 'network',
      raw,
      cause: error,
    })
  }
  return new TorchError(raw || 'Unknown error.', { raw, cause: error })
}

/** Primary UI sentence for an error; raw text stays in `details`. */
export function describeError(error: unknown): string {
  return toTorchError(error).message
}

/** Require a valid C... contract StrKey. */
export function assertContractAddress(address: string): void {
  if (!StrKey.isValidContract(address)) {
    throw new TorchError('Target must be a contract address starting with C.', {
      kind: 'validation',
      raw: `invalid contract address: ${address}`,
    })
  }
}

/** Require a valid G... account StrKey. */
export function assertAccountAddress(address: string): void {
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new TorchError('Owner must be a Stellar account address starting with G.', {
      kind: 'validation',
      raw: `invalid account address: ${address}`,
    })
  }
}

export function networkLabel(_network: Network): string {
  return 'Testnet'
}
