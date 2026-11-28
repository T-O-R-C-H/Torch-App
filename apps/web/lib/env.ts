import 'server-only'
import { z } from 'zod'
import type { Network } from '@torch/sdk'

const contractId = z.string().regex(/^C[A-Z2-7]{55}$/, 'must be a 56-character C... contract address')

const schema = z.object({
  STELLAR_RPC_URL: z.string().url(),
  STELLAR_NETWORK_PASSPHRASE: z.string().min(1),
  REGISTRY_CONTRACT_ID: contractId,
  DATABASE_URL: z.string().min(1).optional(),
})

export class EnvError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EnvError'
  }
}

/**
 * Validated lazily so `next build` works without production secrets.
 * Never import this from a client component.
 */
export function serverEnv(): z.infer<typeof schema> {
  const parsed = schema.safeParse({
    STELLAR_RPC_URL: process.env.STELLAR_RPC_URL,
    STELLAR_NETWORK_PASSPHRASE: process.env.STELLAR_NETWORK_PASSPHRASE,
    REGISTRY_CONTRACT_ID: process.env.REGISTRY_CONTRACT_ID,
    DATABASE_URL: process.env.DATABASE_URL || undefined,
  })
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new EnvError(`The server is not configured: ${missing}. See .env.example.`)
  }
  return parsed.data
}

export function serverNetwork(): Network {
  const env = serverEnv()
  return {
    rpcUrl: env.STELLAR_RPC_URL,
    networkPassphrase: env.STELLAR_NETWORK_PASSPHRASE,
    contractId: env.REGISTRY_CONTRACT_ID,
  }
}

export function databaseUrl(): string | undefined {
  return serverEnv().DATABASE_URL
}

/** Public chain identifier for display only. No secret ever lives here. */
export const PUBLIC_CONTRACT_ID =
  process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID ??
  'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P'

export const EXPECTED_NETWORK_PASSPHRASE = 'Test SDF Network ; September 2015'
export const EXPLORER_BASE = 'https://stellar.expert/explorer/testnet'
export const CONTRACT_REPO_URL = 'https://github.com/t-o-r-c-h/T.O.R.C.H'
export const DOCS_URL = 'https://t-o-r-c-h.github.io/T.O.R.C.H/'
