import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const root = 'apps/web/.next/static'
const forbidden = ['KEEPER_SECRET_KEY', 'ALERT_WEBHOOK_URL']
const databaseUrlPattern = /DATABASE_URL/

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(full)))
    else if (/\.(js|mjs|css|html|json|map)$/.test(entry.name)) files.push(full)
  }
  return files
}

let hits = 0
try {
  const files = await walk(root)
  for (const file of files) {
    const text = await readFile(file, 'utf8')
    for (const needle of forbidden) {
      if (text.includes(needle)) {
        console.error(`Secret env name ${needle} found in client bundle: ${file}`)
        hits += 1
      }
    }
    if (databaseUrlPattern.test(text)) {
      console.error(`DATABASE_URL found in client bundle: ${file}`)
      hits += 1
    }
  }
  if (files.length === 0) {
    console.error(`No client bundle found at ${root}. Run pnpm build first.`)
    process.exit(1)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}

if (hits > 0) process.exit(1)
console.log(`Client bundle clean: no secret env names in ${root}.`)
