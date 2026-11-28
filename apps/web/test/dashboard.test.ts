import { describe, expect, it } from 'vitest'
import type { ContractTtl } from '@torch/sdk'
import {
  keeperNote,
  policyState,
  targetState,
} from '../lib/status'
import { validateRegistration } from '../lib/register'
import { CONTRACT_ERRORS } from '@torch/sdk'
import { toTorchError } from '@torch/sdk'

const ttl = (remaining: number | null, archived = false): ContractTtl => ({
  target: 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P',
  latestLedger: 100,
  instance: remaining === null ? null : { liveUntilLedger: 100 + remaining, remaining, archived },
  code: remaining === null ? null : { liveUntilLedger: 100 + remaining, remaining, archived },
  instanceLiveUntil: remaining === null ? null : 100 + remaining,
  codeLiveUntil: remaining === null ? null : 100 + remaining,
  wasmHash: 'aa',
  effectiveRemaining: remaining,
  archived,
})

const baseInput = {
  target: 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P',
  threshold: 1000,
  extendTo: 2_000_000,
  ownerCount: 0,
  hasWallet: true,
  networkOk: true,
}

describe('independent policy and target states', () => {
  it('keeps paused and archived independent', () => {
    const policy = { active: false, threshold: 1000 }
    expect(policyState(policy)).toBe('paused')
    expect(targetState(ttl(null, true), policy.threshold)).toBe('archived')
    expect(keeperNote(policy, 'archived')).toContain('cannot restore')
  })

  it('shows paused + due as skipped', () => {
    const policy = { active: false, threshold: 1000 }
    expect(targetState(ttl(900), policy.threshold)).toBe('due')
    expect(keeperNote(policy, 'due')).toContain('not extended')
  })

  it('distinguishes due from healthy', () => {
    expect(targetState(ttl(1000), 1000)).toBe('due')
    expect(targetState(ttl(1001), 1000)).toBe('healthy')
  })

  it('renders a failed TTL read as unknown, not zero', () => {
    expect(targetState(ttl(null), 1000)).toBe('unknown')
    expect(targetState(undefined, 1000)).toBe('unknown')
  })
})

describe('registration validation', () => {
  it('rejects a G... account as target', () => {
    expect(
      validateRegistration({
        ...baseInput,
        target: 'GB2RBEIGIS6U5TYEL7WWV43H7HYX75VZGHUCBSUJ7Q35XDLTWCORCFMI',
      }),
    ).toContain('contract address')
  })

  it('enforces bounds', () => {
    expect(validateRegistration({ ...baseInput, threshold: 99 })).toContain('at least')
    expect(validateRegistration({ ...baseInput, extendTo: 1000 })).toContain('greater than')
    expect(validateRegistration({ ...baseInput, extendTo: 3_110_401 })).toContain('at most')
  })

  it('blocks at the 20-policy cap', () => {
    expect(validateRegistration({ ...baseInput, ownerCount: 20 })).toContain('20 policies')
  })

  it('requires a wallet on testnet', () => {
    expect(validateRegistration({ ...baseInput, hasWallet: false })).toContain('Connect Freighter')
    expect(validateRegistration({ ...baseInput, networkOk: false })).toContain('Testnet')
  })

  it('accepts valid input', () => {
    expect(validateRegistration(baseInput)).toBeNull()
  })
})

describe('API-facing error contract', () => {
  it('keeps PolicyNotFound distinct and maps it to a 404 sentence', () => {
    const decoded = toTorchError(new Error('HostError: Error(Contract, #4)'))
    expect(decoded.code).toBe(4)
    expect(CONTRACT_ERRORS[4]).toContain('never reused')
  })
})
