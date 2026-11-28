import { readContractTtl, readPolicy, toTorchError } from '@torch/sdk'
import { NextResponse } from 'next/server'
import { chain } from '@/lib/chain'
import { jsonError, jsonOk } from '@/lib/http'
import { databaseUrl } from '@/lib/env'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const parsed = Number(id)
  if (!Number.isInteger(parsed) || parsed < 0) {
    return NextResponse.json(
      {
        error: 'PolicyNotFound',
        message: 'Policy ids are non-negative integers. This id never existed.',
        neverReused: true,
        details: null,
      },
      { status: 404 },
    )
  }

  try {
    const { server, network } = chain()
    const policy = await readPolicy(server, network, parsed)
    const ttl = await readContractTtl(server, policy.target)
    return jsonOk({
      policy,
      ttl,
      historyAvailable: Boolean(databaseUrl()),
      fetchedAt: new Date().toISOString(),
    })
  } catch (error) {
    const decoded = toTorchError(error)
    if (decoded.code === 4) {
      return NextResponse.json(
        {
          error: 'PolicyNotFound',
          message:
            'Policy not found. It was removed or never existed. Ids start at 0 and are never reused.',
          neverReused: true,
          details: decoded.raw,
        },
        { status: 404 },
      )
    }
    return jsonError(error)
  }
}
