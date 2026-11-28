import type { ContractTtl, Policy } from '@torch/sdk'

export type PolicyState = 'active' | 'paused'
export type TargetState = 'healthy' | 'due' | 'archived' | 'unknown'

export function policyState(policy: Pick<Policy, 'active'>): PolicyState {
  return policy.active ? 'active' : 'paused'
}

/**
 * Target state is derived from the chain TTL read and is independent of the
 * policy's own active flag. A failed read is `unknown`, never zero.
 */
export function targetState(
  ttl: Pick<ContractTtl, 'archived' | 'effectiveRemaining'> | null | undefined,
  threshold: number,
): TargetState {
  if (!ttl) return 'unknown'
  if (ttl.archived) return 'archived'
  if (ttl.effectiveRemaining === null) return 'unknown'
  return ttl.effectiveRemaining <= threshold ? 'due' : 'healthy'
}

export function targetStateLabel(state: TargetState): string {
  switch (state) {
    case 'healthy':
      return 'Healthy'
    case 'due':
      return 'Due'
    case 'archived':
      return 'Archived'
    case 'unknown':
      return 'Unknown'
  }
}

export function policyStateLabel(state: PolicyState): string {
  return state === 'active' ? 'Active' : 'Paused'
}

/** A paused policy is never protected, even when its target is healthy. */
export function keeperNote(policy: Pick<Policy, 'active'>, state: TargetState): string | null {
  if (policy.active) return null
  if (state === 'archived') return 'Keeper will skip it. Torch cannot restore an archived contract.'
  if (state === 'due') return 'Keeper will skip it: paused policies are not extended.'
  return 'Keeper will skip it while paused.'
}
