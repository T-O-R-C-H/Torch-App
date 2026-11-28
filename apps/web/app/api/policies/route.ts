import { readCount, readContractTtls, readPolicies, readPoliciesByOwner } from '@torch/sdk'
import type { NextRequest } from 'next/server'
import { chain } from '@/lib/chain'
import { jsonError, jsonOk } from '@/lib/http'

export const dynamic = 'force-dynamic'

function integer(value: string | null, fallback: number): number {
  if (value === null || value.trim() === '') return fallback
  const parsed = Number(value)
  return Number.isInteger(parsed) ? parsed : fallback
}

export async function GET(request: NextRequest) {
  try {
    const { server, network } = chain()
    const owner = request.nextUrl.searchParams.get('owner')
    if (owner) {
      const policies = await readPoliciesByOwner(server, network, owner)
      const targets = [...new Set(policies.map((policy) => policy.target))]
      const ttls = await readContractTtls(server, targets)
      return jsonOk({
        policies,
        ttls,
        count: policies.length,
        page: 0,
        limit: policies.length,
        fetchedAt: new Date().toISOString(),
      })
    }
    const page = Math.max(0, integer(request.nextUrl.searchParams.get('page'), 0))
    const limit = Math.min(50, Math.max(1, integer(request.nextUrl.searchParams.get('limit'), 50)))

    const count = await readCount(server, network)
    const policies = await readPolicies(server, network, page, limit)
    const targets = [...new Set(policies.map((policy) => policy.target))]
    const ttls = await readContractTtls(server, targets)

    return jsonOk({
      policies,
      ttls,
      count,
      page,
      limit,
      fetchedAt: new Date().toISOString(),
    })
  } catch (error) {
    return jsonError(error)
  }
}
