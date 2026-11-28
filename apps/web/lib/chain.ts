import 'server-only'
import { readAllPolicies, readContractTtls, serverFor, type ContractTtl, type Policy } from '@torch/sdk'
import { serverNetwork } from './env'

export function chain() {
  const network = serverNetwork()
  const server = serverFor(network)
  return { server, network }
}

export type Scan = {
  policies: Policy[]
  ttls: Map<string, ContractTtl>
  latestLedger: number
}

/**
 * Chain state only. Postgres is never consulted for policy state, bounds,
 * ownership or activity; it only stores extension history.
 */
export async function scanPolicies(): Promise<Scan> {
  const { server, network } = chain()
  const latest = await server.getLatestLedger()
  const policies = await readAllPolicies(server, network)
  const targets = [...new Set(policies.map((policy) => policy.target))]
  const ttls = await readContractTtls(server, targets)
  return {
    policies,
    ttls: new Map(ttls.map((ttl) => [ttl.target, ttl])),
    latestLedger: latest.sequence,
  }
}
