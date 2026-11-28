import type { ContractTtl, Policy } from '@torch/sdk'

export type DueItem = { policy: Policy; ttl: ContractTtl; remaining: number }

export const MAX_WORK_PER_PASS = 10

/**
 * A policy is due when it is active, the target is not archived, and the
 * effective remaining TTL is at or below the policy threshold. Unknown TTLs are
 * skipped, never treated as zero. Urgent work comes first.
 */
export function selectDue(
  policies: Policy[],
  ttls: Map<string, ContractTtl> | ContractTtl[],
  options: { maxWork?: number } = {},
): DueItem[] {
  const byTarget = ttls instanceof Map ? ttls : new Map(ttls.map((ttl) => [ttl.target, ttl]))
  const due: DueItem[] = []

  for (const policy of policies) {
    if (!policy.active) continue
    const ttl = byTarget.get(policy.target)
    if (!ttl || ttl.archived) continue
    if (ttl.effectiveRemaining === null) continue
    if (ttl.effectiveRemaining <= policy.threshold) {
      due.push({ policy, ttl, remaining: ttl.effectiveRemaining })
    }
  }

  due.sort((a, b) => a.remaining - b.remaining || a.policy.id - b.policy.id)
  const cap = Math.max(1, options.maxWork ?? MAX_WORK_PER_PASS)
  return due.slice(0, cap)
}

export function dueCount(policies: Policy[], ttls: ContractTtl[]): number {
  return selectDue(policies, ttls, { maxWork: Number.MAX_SAFE_INTEGER }).length
}
