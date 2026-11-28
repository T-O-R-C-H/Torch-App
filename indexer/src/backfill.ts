import { scValToNative, serverFor, toTorchError, type Network } from '@torch/sdk'
import { loadConfig } from './config.js'
import { ensureSchema, getState, recordExtension, setState, sqlClient } from './history.js'

import { decodeEvent } from './events.js'

const PAGE_LIMIT = 200

/** Reads `Extended` events. RPC does not retain events forever; this is not complete history. */
async function main(): Promise<void> {
  const config = loadConfig()
  if (!config.databaseUrl) {
    console.error('DATABASE_URL is required to backfill history.')
    process.exit(1)
  }
  const server = serverFor(config.network)
  const sql = sqlClient(config.databaseUrl)
  await ensureSchema(sql)

  const network: Network = config.network
  const health = await server.getHealth()
  const saved = await getState(sql, 'backfill_start_ledger')
  const startLedger =
    config.startLedger ?? (saved ? Number(saved) : health.oldestLedger)

  // Always record the earliest ledger this history covers.
  const recorded = saved ? Number(saved) : null
  if (recorded === null || !Number.isFinite(recorded) || startLedger < recorded) {
    await setState(sql, 'backfill_start_ledger', String(startLedger))
  }

  let cursor: string | undefined
  let inserted = 0
  let scanned = 0
  let pages = 0

  while (pages < 500) {
    pages += 1
    const response = await server.getEvents({
      ...(cursor ? { cursor } : { startLedger }),
      filters: [{ type: 'contract', contractIds: [network.contractId] }],
      limit: PAGE_LIMIT,
    })

    for (const event of response.events) {
      scanned += 1
      const topics = event.topic.map((topic) => {
        try {
          return scValToNative(topic)
        } catch {
          return null
        }
      })
      let data: unknown = null
      try {
        data = scValToNative(event.value)
      } catch {
        data = null
      }
      const decoded = decodeEvent(topics, data)
      if (!decoded) continue
      await recordExtension(sql, {
        policyId: decoded.id,
        target: decoded.target,
        extendedAtLedger: decoded.extendedAt ?? event.ledger,
        extensionTxHash: null,
        remainingBefore: null,
        remainingAfter: null,
        reportTxHash: event.txHash,
        reportLedger: event.ledger,
        source: 'event',
      })
      inserted += 1
    }

    const nextCursor = response.cursor
    if (!nextCursor || response.events.length < PAGE_LIMIT || nextCursor === cursor) break
    cursor = nextCursor
  }

  console.log(
    JSON.stringify({
      msg: 'backfill complete',
      startLedger,
      scanned,
      inserted,
      historyStartsAt: startLedger,
    }),
  )
  await sql.end({ timeout: 5 })
}

void main().catch(async (error: unknown) => {
  console.error(JSON.stringify({ msg: 'backfill failed', error: toTorchError(error).message }))
  process.exit(1)
})
