import { describe, expect, it } from 'vitest'
import { xdr } from '@stellar/stellar-sdk'
import {
  MAX_EXTEND,
  MIN_THRESHOLD,
  bytesToHex,
  decodePolicy,
  describeError,
  effectiveRemainingFor,
  entryTtlAt,
  extractContractCode,
  formatNumber,
  ledgerDuration,
  shortAddress,
  toTorchError,
  validateBounds,
} from '../src/index.js'

describe('validateBounds', () => {
  it('rejects 99 and accepts 100', () => {
    expect(validateBounds(99, 2000)).toMatchObject({ ok: false, field: 'threshold' })
    expect(validateBounds(MIN_THRESHOLD, 2000)).toEqual({ ok: true })
  })

  it('rejects extend_to equal to threshold and accepts a larger value', () => {
    expect(validateBounds(1000, 1000)).toMatchObject({ ok: false, field: 'extendTo' })
    expect(validateBounds(1000, 1001)).toEqual({ ok: true })
  })

  it('accepts the maximum and rejects one above it', () => {
    expect(validateBounds(100, MAX_EXTEND)).toEqual({ ok: true })
    expect(validateBounds(100, MAX_EXTEND + 1)).toMatchObject({ ok: false, field: 'extendTo' })
  })

  it('rejects non-integers', () => {
    expect(validateBounds(100.5, 2000).ok).toBe(false)
    expect(validateBounds(100, Number.NaN).ok).toBe(false)
  })
})

describe('ledgerDuration', () => {
  it('converts at 5 seconds per ledger', () => {
    expect(ledgerDuration(1000).seconds).toBe(5000)
    expect(ledgerDuration(1000).human).toBe('~83 minutes')
    expect(ledgerDuration(17_280).human).toBe('~1.0 days')
    expect(ledgerDuration(3_110_400).human).toBe('~180 days')
  })

  it('never renders negative values as a countdown', () => {
    expect(ledgerDuration(-5)).toEqual({ seconds: 0, human: '0 ledgers' })
  })
})

describe('formatting and bytes', () => {
  it('formats thousands', () => {
    expect(formatNumber(1_234_567)).toBe('1,234,567')
  })

  it('shortens addresses without mangling them', () => {
    expect(shortAddress('CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P')).toBe(
      'CAPAB…RD5P',
    )
  })

  it('hex-encodes Uint8Array explicitly', () => {
    expect(bytesToHex(Uint8Array.from([0, 15, 255]))).toBe('000fff')
  })
})

describe('error decoding', () => {
  it('extracts contract codes', () => {
    expect(extractContractCode('HostError: Error(Contract, #5)')).toBe(5)
    expect(extractContractCode('HostError: Error(Contract, #99)')).toBe(99)
    expect(extractContractCode('Error(Auth, InvalidAction)')).toBeNull()
  })

  it('maps live codes to sentences and keeps reserved codes distinct', () => {
    expect(describeError(new Error('HostError: Error(Contract, #4)'))).toContain('never reused')
    expect(describeError(new Error('HostError: Error(Contract, #5)'))).toContain('greater than threshold')
    expect(describeError(new Error('HostError: Error(Contract, #9)'))).toContain('20 policies')
    expect(describeError(new Error('HostError: Error(Contract, #10)'))).toContain('ahead')
    expect(describeError(new Error('HostError: Error(Contract, #6)'))).toContain('reserved')
  })

  it('handles auth errors and unknown codes', () => {
    expect(toTorchError(new Error('HostError: Error(Auth, InvalidAction)')).kind).toBe('auth')
    expect(describeError(new Error('HostError: Error(Contract, #42)'))).toContain('#42')
    expect(toTorchError({ weird: true }).message).toBeTruthy()
  })
})

describe('policy codec', () => {
  it('normalizes snake_case fields', () => {
    const policy = decodePolicy({
      id: 3,
      owner: 'GB2RBEIGIS6U5TYEL7WWV43H7HYX75VZGHUCBSUJ7Q35XDLTWCORCFMI',
      target: 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P',
      threshold: 1000,
      extend_to: 2_000_000,
      active: true,
      registered_at: 123,
      last_reported: 0,
    })
    expect(policy.extendTo).toBe(2_000_000)
    expect(policy.lastReported).toBe(0)
    expect(policy.active).toBe(true)
  })

  it('rejects malformed addresses instead of trusting them', () => {
    expect(() =>
      decodePolicy({
        id: 1,
        owner: 'not-an-address',
        target: 'also-not',
        threshold: 100,
        extend_to: 200,
        active: true,
        registered_at: 1,
        last_reported: 0,
      }),
    ).toThrow()
  })
})

describe('TTL math', () => {
  it('computes remaining and archives at or below the latest ledger', () => {
    expect(entryTtlAt(1000, 900)).toEqual({
      liveUntilLedger: 1000,
      remaining: 100,
      archived: false,
    })
    expect(entryTtlAt(1000, 1000)?.archived).toBe(true)
    expect(entryTtlAt(1000, 1001)?.remaining).toBe(0)
    expect(entryTtlAt(undefined, 1000)).toBeNull()
  })

  it('uses the shorter clock', () => {
    const instance = entryTtlAt(2000, 1000)
    const code = entryTtlAt(1500, 1000)
    expect(effectiveRemainingFor(instance, code, true)).toBe(500)
  })

  it('treats a live instance with archived or missing code as dead', () => {
    expect(effectiveRemainingFor(entryTtlAt(2000, 1000), null, true)).toBe(0)
    expect(effectiveRemainingFor(entryTtlAt(2000, 1000), entryTtlAt(900, 1000), true)).toBe(0)
    expect(effectiveRemainingFor(null, null, true)).toBeNull()
  })

  it('handles a non-Wasm executable through the instance clock', () => {
    expect(effectiveRemainingFor(entryTtlAt(2000, 1000), null, false)).toBe(1000)
  })

  it('builds a u32 ScVal', () => {
    const value = xdr.ScVal.scvU32(7)
    expect(value.toXdr('base64')).toBeTruthy()
  })
})
