import { describe, expect, it } from 'vitest'
import { decodeEvent } from '../src/events.js'

describe('Extended event decoding', () => {
  it('accepts the on-chain lowercase topic', () => {
    expect(decodeEvent(['extended', 0], { extended_at: 5951913 })).toEqual({
      id: 0,
      target: 'unknown',
      extendedAt: 5951913,
    })
  })

  it('accepts the documented capitalized name', () => {
    expect(decodeEvent(['Extended', 4n], { target: 'CAAA' })?.id).toBe(4)
  })

  it('ignores other events', () => {
    expect(decodeEvent(['registered', 0], {})).toBeNull()
    expect(decodeEvent([null, 0], {})).toBeNull()
  })

  it('does not invent an extended_at value', () => {
    expect(decodeEvent(['extended', 1], {})?.extendedAt).toBeNull()
    expect(decodeEvent(['extended', 1], null)?.target).toBe('unknown')
  })
})
