import { readFile } from 'node:fs/promises'
import postgres from 'postgres'

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('DATABASE_URL is required to run migrations.')
    process.exit(1)
  }
  const sql = postgres(url, {
    max: 1,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require',
  })
  try {
    const migration = await readFile(
      new URL('../migrations/001_extension_history.sql', import.meta.url),
      'utf8',
    )
    await sql.unsafe(migration)
    console.log('History schema is up to date (extension_history, indexer_state).')
  } finally {
    await sql.end({ timeout: 5 })
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
