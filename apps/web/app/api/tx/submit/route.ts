import { submitSigned } from '@torch/sdk'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { chain } from '@/lib/chain'
import { jsonError, jsonOk } from '@/lib/http'

export const dynamic = 'force-dynamic'

const schema = z.object({ xdr: z.string().min(1).max(200_000) }).strict()

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 20
const buckets = new Map<string, { count: number; resetAt: number }>()

function limited(key: string): boolean {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS })
    return false
  }
  bucket.count += 1
  return bucket.count > MAX_PER_WINDOW
}

export async function POST(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    'unknown'
  if (limited(ip)) {
    return NextResponse.json(
      { error: 'RateLimited', message: 'Too many submissions. Try again in a minute.' },
      { status: 429 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'InvalidBody', message: 'Body must be JSON.' }, { status: 400 })
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'InvalidBody', message: 'A signed transaction XDR is required.' },
      { status: 400 },
    )
  }

  try {
    const { server, network } = chain()
    const result = await submitSigned({
      server,
      networkPassphrase: network.networkPassphrase,
      network,
      xdr: parsed.data.xdr,
    })
    return jsonOk(result)
  } catch (error) {
    return jsonError(error, 400)
  }
}
