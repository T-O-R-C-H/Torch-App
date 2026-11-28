import { MAX_EXTEND, MIN_THRESHOLD, SECONDS_PER_LEDGER } from './types'

/** Ledgers are not timestamps. Convert at ~5 seconds per ledger, labelled approximate. */
export function ledgerDuration(ledgers: number): { seconds: number; human: string } {
  const safe = Number.isFinite(ledgers) ? Math.max(0, Math.trunc(ledgers)) : 0
  const seconds = safe * SECONDS_PER_LEDGER
  if (safe === 0) return { seconds, human: '0 ledgers' }

  if (seconds < 60) {
    return { seconds, human: `~${Math.round(seconds)} seconds` }
  }
  if (seconds < 7200) {
    const minutes = seconds / 60
    return { seconds, human: `~${minutes < 10 ? minutes.toFixed(1) : Math.round(minutes)} minutes` }
  }
  if (seconds < 86_400) {
    const hours = seconds / 3600
    return { seconds, human: `~${hours < 10 ? hours.toFixed(1) : Math.round(hours)} hours` }
  }
  const days = seconds / 86_400
  return { seconds, human: `~${days < 10 ? days.toFixed(1) : Math.round(days)} days` }
}

/** 1,234,567 */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

export function formatLedger(value: number | null | undefined): string {
  return value === null || value === undefined ? 'unknown' : formatNumber(value)
}

export function shortAddress(address: string, size = 4): string {
  if (address.length <= size * 2 + 1) return address
  return `${address.slice(0, size + 1)}…${address.slice(-size)}`
}

export function truncateMiddle(value: string, head = 10, tail = 8): string {
  if (value.length <= head + tail + 1) return value
  return `${value.slice(0, head)}…${value.slice(-tail)}`
}

/** Explicit hex helper. `Uint8Array.toString('hex')` silently yields "1,2,3". */
export function bytesToHex(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
  return out
}

/** Format a wall clock fetch time, always in UTC so SSR and client agree. */
export function utcTime(iso: string | number | Date): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'unknown time'
  return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`
}

export type BoundsCheck =
  | { ok: true }
  | { ok: false; field: 'threshold' | 'extendTo'; message: string }

/** Local mirror of contract bounds, used to fail before simulation. */
export function validateBounds(threshold: number, extendTo: number): BoundsCheck {
  if (!Number.isInteger(threshold) || !Number.isInteger(extendTo)) {
    return { ok: false, field: 'threshold', message: 'Both bounds must be whole numbers of ledgers.' }
  }
  if (threshold < MIN_THRESHOLD) {
    return { ok: false, field: 'threshold', message: `Threshold must be at least ${formatNumber(MIN_THRESHOLD)} ledgers.` }
  }
  if (extendTo > MAX_EXTEND) {
    return { ok: false, field: 'extendTo', message: `Extend to must be at most ${formatNumber(MAX_EXTEND)} ledgers.` }
  }
  if (extendTo <= threshold) {
    return { ok: false, field: 'extendTo', message: 'Extend to must be greater than the threshold.' }
  }
  return { ok: true }
}
