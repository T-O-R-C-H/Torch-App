import 'server-only'
import postgres from 'postgres'
import { databaseUrl } from './env'

export type HistoryRow = {
  policyId: number
  target: string
  extendedAtLedger: number
  extensionTxHash: string | null
  remainingBefore: number | null
  remainingAfter: number | null
  reportTxHash: string | null
  reportLedger: number | null
  source: 'keeper' | 'event'
  createdAt: string
}

export type HistoryResult =
  | { available: true; rows: HistoryRow[]; historyStartsAt: number | null }
  | { available: false; reason: string }

let client: ReturnType<typeof postgres> | null = null

function db(): ReturnType<typeof postgres> | null {
  const url = databaseUrl()
  if (!url) return null
  if (!client) {
    client = postgres(url, {
      max: 3,
      idle_timeout: 20,
      ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require',
    })
  }
  return client
}

/** Read-only history lookup. Chain state is never stored here. */
export async function historyFor(policyId: number): Promise<HistoryResult> {
  const sql = db()
  if (!sql) {
    return {
      available: false,
      reason:
        'History needs the indexer and a Postgres database. The chain still shows the last report ledger.',
    }
  }
  try {
    const rows = await sql<HistoryRow[]>`
      select
        policy_id as "policyId",
        target,
        extended_at_ledger as "extendedAtLedger",
        extension_tx_hash as "extensionTxHash",
        remaining_before as "remainingBefore",
        remaining_after as "remainingAfter",
        report_tx_hash as "reportTxHash",
        report_ledger as "reportLedger",
        source,
        created_at as "createdAt"
      from extension_history
      where policy_id = ${policyId}
      order by extended_at_ledger desc
      limit 50
    `
    const state = await sql<{ value: string }[]>`
      select value from indexer_state where key = 'backfill_start_ledger' limit 1
    `
    const start = state[0]?.value ? Number(state[0].value) : null
    return {
      available: true,
      rows: rows.map((row) => ({
        ...row,
        createdAt: new Date(row.createdAt).toISOString(),
      })),
      historyStartsAt: Number.isFinite(start) ? start : null,
    }
  } catch (error) {
    return {
      available: false,
      reason: `The history database could not be read: ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
    }
  }
}

export async function databaseHealthy(): Promise<boolean> {
  const sql = db()
  if (!sql) return false
  try {
    await sql`select 1`
    return true
  } catch {
    return false
  }
}
