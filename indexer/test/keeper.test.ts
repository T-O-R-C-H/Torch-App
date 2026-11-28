import { describe, expect, it } from 'vitest'
import type { ContractTtl, Policy } from '@torch/sdk'
import { dueCount, selectDue } from '../src/keeper.js'

function policy(overrides: Partial<Policy>): Policy {
  return {
    id: 0,
    owner: 'GB2RBEIGIS6U5TYEL7WWV43H7HYX75VZGHUCBSUJ7Q35XDLTWCORCFMI',
    target: 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P',
    threshold: 1000,
    extendTo: 2_000_000,
    active: true,
    registeredAt: 1,
    lastReported: 0,
    ...overrides,
  }
}

function ttl(overrides: Partial<ContractTtl>): ContractTtl {
  return {
    target: 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P',
    latestLedger: 100,
    instance: { liveUntilLedger: 1050, remaining: 950, archived: false },
    code: { liveUntilLedger: 1100, remaining: 1000, archived: false },
    instanceLiveUntil: 1050,
    codeLiveUntil: 1100,
    wasmHash: 'aa',
    effectiveRemaining: 950,
    archived: false,
    ...overrides,
  }
}

describe('selectDue', () => {
  it('treats remaining <= threshold as due', () => {
    expect(
      selectDue([policy({ threshold: 950 })], [ttl({ effectiveRemaining: 950 })]),
    ).toHaveLength(1)
    expect(
      selectDue([policy({ threshold: 949 })], [ttl({ effectiveRemaining: 950 })]),
    ).toHaveLength(0)
  })

  it('skips paused policies', () => {
    expect(
      selectDue([policy({ active: false, threshold: 5000 })], [ttl({ effectiveRemaining: 1 })]),
    ).toHaveLength(0)
  })

  it('skips archived and unknown targets', () => {
    expect(
      selectDue([policy({})], [ttl({ archived: true, effectiveRemaining: 0 })]),
    ).toHaveLength(0)
    expect(
      selectDue([policy({})], [ttl({ effectiveRemaining: null })]),
    ).toHaveLength(0)
  })

  it('orders urgent first and caps the pass', () => {
    const targets = ['C' + 'A'.repeat(55), 'C' + 'B'.repeat(55), 'C' + 'C'.repeat(55)]
    const policies = [
      policy({ id: 1, target: targets[0] }),
      policy({ id: 2, target: targets[1] }),
      policy({ id: 3, target: targets[2] }),
    ]
    const ttls = [
      ttl({ target: targets[0]!, effectiveRemaining: 900 }),
      ttl({ target: targets[1]!, effectiveRemaining: 10 }),
      ttl({ target: targets[2]!, effectiveRemaining: 500 }),
    ]
    const selected = selectDue(policies, ttls, { maxWork: 2 })
    expect(selected.map((item) => item.policy.id)).toEqual([2, 3])
  })

  it('does no work when nothing is due', () => {
    expect(
      dueCount([policy({ threshold: 100 })], [ttl({ effectiveRemaining: 999_999 })]),
    ).toBe(0)
  })
})
