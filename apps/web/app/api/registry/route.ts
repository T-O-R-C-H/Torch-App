import { readAdmin, readCount, readKeeper, toTorchError } from '@torch/sdk'
import { chain, scanPolicies } from '@/lib/chain'
import { jsonError, jsonOk } from '@/lib/http'
import { targetState } from '@/lib/status'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const { server, network } = chain()
    const latest = await server.getLatestLedger()
    const [count, scan] = await Promise.all([readCount(server, network), scanPolicies()])

    const [keeperResult, adminResult] = await Promise.allSettled([
      readKeeper(server, network),
      readAdmin(server, network),
    ])
    for (const result of [keeperResult, adminResult]) {
      if (result.status === 'rejected') {
        const decoded = toTorchError(result.reason)
        if (decoded.code !== 2) throw decoded
      }
    }
    const keeper = keeperResult.status === 'fulfilled' ? keeperResult.value : null
    const admin = adminResult.status === 'fulfilled' ? adminResult.value : null

    const dueCount = scan.policies.filter(
      (policy) =>
        policy.active &&
        targetState(scan.ttls.get(policy.target) ?? null, policy.threshold) === 'due',
    ).length

    return jsonOk({
      contractId: network.contractId,
      network: 'Testnet',
      latestLedger: latest.sequence,
      count,
      keeper,
      admin,
      keeperConfigured: keeper !== null,
      livePolicyCount: scan.policies.length,
      dueCount,
      pausedCount: scan.policies.filter((policy) => !policy.active).length,
    })
  } catch (error) {
    return jsonError(error)
  }
}
