import { jsonOk } from '@/lib/http'
import { historyFor } from '@/lib/history'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const parsed = Number(id)
  if (!Number.isInteger(parsed) || parsed < 0) {
    return jsonOk({ available: false, reason: 'Policy ids are non-negative integers.' })
  }
  const result = await historyFor(parsed)
  return jsonOk(result)
}
