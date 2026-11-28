import { readFile } from 'node:fs/promises'
import postgres from 'postgres'

export type HistoryRecord = {
  policyId: number
  target: string
  extendedAtLedger: number
  extensionTxHash: string | null
  remainingBefore: number | null
  remainingAfter: number | null
  reportTxHash: string | null
  reportLedger: number | null
  source: 'keeper' | 'event'
}

export function sqlClient(url: string): ReturnType<typeof postgres> {
  return postgres(url, {
    max: 5,
    idle_timeout: 20,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require',
    // `create table if not exists` is idempotent; do not spam notices on boot.
    onnotice: () => {},
  })
}

/** Idempotent schema bootstrap. No policy table: history only. */
export async function ensureSchema(sql: ReturnType<typeof postgres>): Promise<void> {
  const path = new URL('../migrations/001_extension_history.sql', import.meta.url)
  const migration = await readFile(path, 'utf8')
  await sql.unsafe(migration)
}

export async function recordExtension(
  sql: ReturnType<typeof postgres>,
  record: HistoryRecord,
): Promise<void> {
  await sql`
    insert into extension_history (
      policy_id, target, extended_at_ledger, extension_tx_hash,
      remaining_before, remaining_after, report_tx_hash, report_ledger, source
    ) values (
      ${record.policyId}, ${record.target}, ${record.extendedAtLedger}, ${record.extensionTxHash},
      ${record.remainingBefore}, ${record.remainingAfter}, ${record.reportTxHash},
      ${record.reportLedger}, ${record.source}
    )
    on conflict do nothing
  `
}

export async function setState(
  sql: ReturnType<typeof postgres>,
  key: string,
  value: string,
): Promise<void> {
  await sql`
    insert into indexer_state (key, value) values (${key}, ${value})
    on conflict (key) do update set value = excluded.value
  `
}

export async function getState(
  sql: ReturnType<typeof postgres>,
  key: string,
): Promise<string | null> {
  const rows = await sql<{ value: string }[]>`
    select value from indexer_state where key = ${key} limit 1
  `
  return rows[0]?.value ?? null
}
