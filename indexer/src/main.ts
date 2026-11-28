import {
  extendContractTtl,
  readAllPolicies,
  readContractTtl,
  readContractTtls,
  readKeeper,
  reportExtension,
  serverFor,
  toTorchError,
} from '@torch/sdk'
import type postgres from 'postgres'
import { sendAlert } from './alerts.js'
import { loadConfig } from './config.js'
import { ensureSchema, recordExtension, sqlClient } from './history.js'
import { selectDue } from './keeper.js'

async function main(): Promise<void> {
  const config = loadConfig()
  const server = serverFor(config.network)
  const keeperAddress = config.keeper.publicKey()

  let configuredKeeper: string
  try {
    configuredKeeper = await readKeeper(server, config.network)
  } catch (error) {
    console.error(
      JSON.stringify({
        msg: 'startup failed: registry keeper() could not be read',
        error: toTorchError(error).message,
      }),
    )
    process.exit(1)
  }

  if (configuredKeeper !== keeperAddress) {
    console.error(
      JSON.stringify({
        msg: 'startup failed: signer is not the configured keeper',
        signer: keeperAddress,
        keeper: configuredKeeper,
      }),
    )
    process.exit(1)
  }

  let sql: ReturnType<typeof postgres> | null = null
  if (config.databaseUrl) {
    try {
      sql = sqlClient(config.databaseUrl)
      await ensureSchema(sql)
    } catch (error) {
      console.error(
        JSON.stringify({
          msg: 'database unavailable; keeper continues without history',
          error: error instanceof Error ? error.message : String(error),
        }),
      )
      sql = null
    }
  }

  console.log(
    JSON.stringify({
      msg: 'keeper started',
      keeper: keeperAddress,
      contract: config.network.contractId,
      pollSeconds: config.pollSeconds,
      history: sql ? 'postgres' : 'disabled',
    }),
  )

  let stopping = false
  let wake: (() => void) | null = null
  let currentPass: Promise<void> | null = null

  const shutdown = (signal: string) => {
    if (stopping) return
    stopping = true
    console.log(JSON.stringify({ msg: 'shutdown requested; finishing current item', signal }))
    wake?.()
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))

  const runPass = async (): Promise<void> => {
    let scanned = 0
    let due = 0
    let extended = 0
    let failed = 0

    try {
      const policies = await readAllPolicies(server, config.network)
      scanned = policies.length
      const ttls = await readContractTtls(
        server,
        [...new Set(policies.map((policy) => policy.target))],
      )
      // `due` reports every due policy; the per-pass cap only limits work.
      due = selectDue(policies, ttls, { maxWork: Number.MAX_SAFE_INTEGER }).length
      const work = selectDue(policies, ttls)

      for (const item of work) {
        if (stopping) break
        const { policy } = item
        try {
          // Another keeper may have acted since the batch read.
          const fresh = await readContractTtl(server, policy.target)
          if (fresh.archived) {
            failed += 1
            console.error(
              JSON.stringify({
                msg: 'refused to extend an archived target',
                policyId: policy.id,
                target: policy.target,
              }),
            )
            await sendAlert(config.alertWebhookUrl, {
              type: 'archived',
              policyId: policy.id,
              target: policy.target,
              at: new Date().toISOString(),
            })
            continue
          }
          const remainingBefore = fresh.effectiveRemaining
          if (remainingBefore === null) {
            failed += 1
            console.error(
              JSON.stringify({
                msg: 'TTL read returned no value',
                policyId: policy.id,
                target: policy.target,
              }),
            )
            continue
          }
          if (remainingBefore >= policy.extendTo) {
            continue
          }

          const extension = await extendContractTtl({
            server,
            networkPassphrase: config.network.networkPassphrase,
            signer: config.keeper,
            target: policy.target,
            extendTo: policy.extendTo,
          })
          if (extension.status === 'already') continue

          const ledger = extension.ledger

          // Reporting is separate and may fail. The extension already landed.
          let reportTxHash: string | null = null
          let reportLedger: number | null = null
          try {
            const report = await reportExtension({
              server,
              network: config.network,
              signer: config.keeper,
              id: policy.id,
              ledger,
            })
            reportTxHash = report.hash
            reportLedger = report.ledger
          } catch (reportError) {
            console.error(
              JSON.stringify({
                msg: 'extension landed but report failed',
                policyId: policy.id,
                txHash: extension.hash,
                ledger,
                error: toTorchError(reportError).message,
              }),
            )
          }

          if (sql) {
            try {
              await recordExtension(sql, {
                policyId: policy.id,
                target: policy.target,
                extendedAtLedger: ledger,
                extensionTxHash: extension.hash,
                remainingBefore,
                remainingAfter: policy.extendTo,
                reportTxHash,
                reportLedger,
                source: 'keeper',
              })
            } catch (dbError) {
              // A logging failure is not an extension failure. Never re-send.
              console.error(
                JSON.stringify({
                  msg: 'history insert failed; extension already landed',
                  policyId: policy.id,
                  txHash: extension.hash,
                  error: dbError instanceof Error ? dbError.message : String(dbError),
                }),
              )
            }
          }

          extended += 1
          console.log(
            JSON.stringify({
              msg: 'extension succeeded',
              policyId: policy.id,
              target: policy.target,
              txHash: extension.hash,
              ledger,
              remainingBefore,
              remainingAfter: policy.extendTo,
              reported: reportTxHash !== null,
            }),
          )
          await sendAlert(config.alertWebhookUrl, {
            type: 'extended',
            policyId: policy.id,
            target: policy.target,
            txHash: extension.hash,
            ledger,
            remainingBefore,
            at: new Date().toISOString(),
          })
        } catch (error) {
          failed += 1
          const decoded = toTorchError(error)
          console.error(
            JSON.stringify({
              msg: 'extension failed',
              policyId: policy.id,
              target: policy.target,
              remainingBefore: item.remaining,
              error: decoded.message,
              raw: decoded.raw,
            }),
          )
          await sendAlert(config.alertWebhookUrl, {
            type: 'failed',
            policyId: policy.id,
            target: policy.target,
            remainingBefore: item.remaining,
            error: decoded.message,
            at: new Date().toISOString(),
          })
        }
      }
    } catch (error) {
      failed += 1
      console.error(
        JSON.stringify({ msg: 'pass failed', error: toTorchError(error).message }),
      )
    }

    console.log(JSON.stringify({ scanned, due, extended, failed, msg: 'pass complete' }))
  }

  while (!stopping) {
    currentPass = runPass()
    await currentPass
    currentPass = null
    if (stopping) break
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, config.pollSeconds * 1000)
      wake = () => {
        clearTimeout(timer)
        resolve()
      }
    })
    wake = null
  }

  if (currentPass) await currentPass
  if (sql) await sql.end({ timeout: 5 })
  console.log(JSON.stringify({ msg: 'keeper stopped' }))
  process.exit(0)
}

void main().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      msg: 'fatal',
      error: error instanceof Error ? error.message : String(error),
    }),
  )
  process.exit(1)
})
