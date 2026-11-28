import 'server-only'
import { z } from 'zod'
import type { Network } from '@torch/sdk'

/**
 * Public testnet constants. None of these is a secret, so a read-only
 * deployment works without configuration. Environment variables still win.
 */
export const TESTNET_DEFAULTS = {
  rpcUrl: 'https://soroban-testnet.stellar.org',
  networkPassphrase: 'Test SDF Network ; September 2015',
  contractId: 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P',
} as const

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
    STELLAR_RPC_URL: process.env.STELLAR_RPC_URL || TESTNET_DEFAULTS.rpcUrl,
    STELLAR_NETWORK_PASSPHRASE:
      process.env.STELLAR_NETWORK_PASSPHRASE || TESTNET_DEFAULTS.networkPassphrase,
    REGISTRY_CONTRACT_ID: process.env.REGISTRY_CONTRACT_ID || TESTNET_DEFAULTS.contractId,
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
  process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID ?? TESTNET_DEFAULTS.contractId

export const EXPECTED_NETWORK_PASSPHRASE = TESTNET_DEFAULTS.networkPassphrase
export const EXPLORER_BASE = 'https://stellar.expert/explorer/testnet'
export const CONTRACT_REPO_URL = 'https://github.com/T-O-R-C-H/Torch-contract'
export const DOCS_URL = 'https://t-o-r-c-h.github.io/Torch-contract/'
