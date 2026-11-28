import { Address, StrKey, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk'
import { TorchError } from './errors'
import type { Policy } from './types'

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    throw new TorchError('The registry returned an unexpected value.', {
      kind: 'unknown',
      raw: JSON.stringify(value),
    })
  }
  return value as Record<string, unknown>
}

function asNumber(value: unknown, field: string): number {
  if (typeof value === 'bigint') return Number(value)
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  throw new TorchError(`The registry returned a malformed ${field}.`, {
    kind: 'unknown',
    raw: `${field}=${String(value)}`,
  })
}

function asAddress(value: unknown, field: string): string {
  const address = value instanceof Address ? value.toString() : typeof value === 'string' ? value : ''
  const valid = StrKey.isValidEd25519PublicKey(address) || StrKey.isValidContract(address)
  if (!valid) {
    throw new TorchError(`The registry returned a malformed ${field} address.`, {
      kind: 'unknown',
      raw: String(value),
    })
  }
  return address
}

/** Decode the contract's WatchPolicy struct into camelCase. */
export function decodePolicy(value: unknown): Policy {
  const record = asRecord(value)
  return {
    id: asNumber(record.id, 'id'),
    owner: asAddress(record.owner, 'owner'),
    target: asAddress(record.target, 'target'),
    threshold: asNumber(record.threshold, 'threshold'),
    extendTo: asNumber(record.extend_to, 'extend_to'),
    active: record.active === true,
    registeredAt: asNumber(record.registered_at, 'registered_at'),
    lastReported: asNumber(record.last_reported, 'last_reported'),
  }
}

export function decodePolicyList(value: unknown): Policy[] {
  if (!Array.isArray(value)) {
    throw new TorchError('The registry returned a malformed policy list.', {
      kind: 'unknown',
      raw: JSON.stringify(value),
    })
  }
  return value.map(decodePolicy)
}

/** Decode a simulated return value into a chain type. */
export function decodeNative(retval: xdr.ScVal): unknown {
  return scValToNative(retval)
}

/** Re-exported so the indexer can decode contract events without a second SDK import. */
export { scValToNative }

/** u32 argument. Rejects non-integers before they can reach the contract. */
export function u32(value: number, field: string): xdr.ScVal {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff_ffff) {
    throw new TorchError(`${field} must be an unsigned 32-bit integer.`, {
      kind: 'validation',
      raw: `${field}=${String(value)}`,
    })
  }
  return nativeToScVal(value, { type: 'u32' })
}

export function addressArg(value: string): xdr.ScVal {
  return new Address(value).toScVal()
}
