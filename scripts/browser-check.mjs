import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const BASE = process.env.BASE_URL ?? 'http://localhost:4310'
const OUT = 'artifacts'
await mkdir(OUT, { recursive: true })

const browser = await chromium.launch()
const problems = []
const results = []

async function visit(context, name, path, readyText, extra) {
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    // A removed policy intentionally returns 404 from the API; the browser
    // logs that as a failed resource. Page errors are still failures.
    if (message.type() === 'error' && !message.text().includes('Failed to load resource')) {
      errors.push(`console: ${message.text()}`)
    }
  })
  try {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' })
    await page.getByText(readyText, { exact: false }).first().waitFor({ timeout: 20_000 })
    // Wallet detection runs on mount; wait for it to settle before capturing.
    await page
      .getByText('Checking Freighter…', { exact: false })
      .first()
      .waitFor({ state: 'detached', timeout: 15_000 })
    await page.waitForTimeout(500)
    if (extra) await extra(page)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    if (overflow) problems.push(`${name}: horizontal overflow`)
    if (errors.length > 0) problems.push(`${name}: ${errors.join(' | ')}`)
    if (!response || !response.ok()) problems.push(`${name}: HTTP ${response?.status()}`)
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
    results.push({ name, path, title: await page.title(), errors: errors.length })
  } catch (error) {
    problems.push(`${name}: ${error.message}`)
    await page.screenshot({ path: `${OUT}/${name}-failed.png`, fullPage: true }).catch(() => {})
  } finally {
    await page.close()
  }
}

const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const mobile = await browser.newContext({ viewport: { width: 375, height: 812 } })

await visit(desktop, 'desktop-overview', '/', 'Next policy id')
await visit(desktop, 'desktop-policies', '/policies', 'Register a target')
await visit(desktop, 'desktop-detail', '/policies/0', 'Whichever is shorter decides', async (page) => {
  await page.getByText('Reported by the keeper', { exact: false }).first().waitFor()
  await page.getByText('Extension history').first().waitFor()
  await page.getByText('event', { exact: true }).first().waitFor({ timeout: 10_000 })
  const archived = await page.getByText('Removed or never existed').count()
  if (archived !== 0) problems.push('desktop-detail: live policy shown as removed')
})
await visit(desktop, 'desktop-removed', '/policies/1', 'Removed or never existed')
await visit(desktop, 'desktop-register', '/register', 'Simulate registration', async (page) => {
  await page.getByRole('button', { name: 'Simulate registration' }).click()
  await page.getByText('Connect Freighter first', { exact: false }).first().waitFor()
})

await visit(mobile, 'mobile-overview', '/', 'Next policy id')
await visit(mobile, 'mobile-policies', '/policies', 'Register a target')
await visit(mobile, 'mobile-detail', '/policies/0', 'Whichever is shorter decides')
await visit(mobile, 'mobile-register', '/register', 'Simulate registration')

await browser.close()

console.log(JSON.stringify({ base: BASE, results, problems }, null, 2))
if (problems.length > 0) process.exit(1)
