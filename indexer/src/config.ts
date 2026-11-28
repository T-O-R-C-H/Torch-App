import { Keypair } from '@stellar/stellar-sdk'
import { z } from 'zod'

const schema = z.object({
  STELLAR_RPC_URL: z.string().url(),
  STELLAR_NETWORK_PASSPHRASE: z.string().min(1),
  REGISTRY_CONTRACT_ID: z.string().regex(/^C[A-Z2-7]{55}$/),
  KEEPER_SECRET_KEY: z.string().regex(/^S[A-Z2-7]{55}$/, 'must be a Stellar secret key starting with S'),
  DATABASE_URL: z.string().min(1).optional(),
  ALERT_WEBHOOK_URL: z.string().url().optional(),
  KEEPER_POLL_SECONDS: z.coerce.number().int().min(5).max(3600).default(30),
  INDEXER_START_LEDGER: z.coerce.number().int().min(1).optional(),
})

export type Config = {
  network: {
    rpcUrl: string
    networkPassphrase: string
    contractId: string
  }
  keeper: Keypair
  databaseUrl?: string
  alertWebhookUrl?: string
  pollSeconds: number
  startLedger?: number
}

/** Fail loudly at startup: a keeper that cannot report should not spin. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env)
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ')
    throw new Error(`Indexer configuration is invalid: ${problems}`)
  }
  const value = parsed.data
  let keeper: Keypair
  try {
    keeper = Keypair.fromSecret(value.KEEPER_SECRET_KEY)
  } catch {
    throw new Error('KEEPER_SECRET_KEY is not a valid Stellar secret key.')
  }
  return {
    network: {
      rpcUrl: value.STELLAR_RPC_URL,
      networkPassphrase: value.STELLAR_NETWORK_PASSPHRASE,
      contractId: value.REGISTRY_CONTRACT_ID,
    },
    keeper,
    databaseUrl: value.DATABASE_URL,
    alertWebhookUrl: value.ALERT_WEBHOOK_URL,
    pollSeconds: value.KEEPER_POLL_SECONDS,
    startLedger: value.INDEXER_START_LEDGER,
  }
}
