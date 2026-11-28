import { NextResponse } from 'next/server'
import { databaseUrl } from '@/lib/env'
import { databaseHealthy } from '@/lib/history'

export const dynamic = 'force-dynamic'

export async function GET() {
  const checkedAt = new Date().toISOString()
  let rpc = false
  let latestLedger: number | null = null
  try {
    const { chain } = await import('@/lib/chain')
    const { server } = chain()
    const latest = await server.getLatestLedger()
    latestLedger = latest.sequence
    rpc = true
  } catch {
    rpc = false
  }

  let databaseConfigured = false
  let database = false
  try {
    databaseConfigured = Boolean(databaseUrl())
    database = databaseConfigured ? await databaseHealthy() : false
  } catch {
    databaseConfigured = false
  }

  return NextResponse.json(
    { ok: rpc, rpc, database, databaseConfigured, latestLedger, checkedAt },
    { status: rpc ? 200 : 503, headers: { 'cache-control': 'no-store' } },
  )
}
