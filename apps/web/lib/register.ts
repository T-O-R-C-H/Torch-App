import { MAX_POLICIES_PER_OWNER, validateBounds } from '@torch/sdk'

export const CONTRACT_RE = /^C[A-Z2-7]{55}$/

export type RegistrationInput = {
  target: string
  threshold: number
  extendTo: number
  ownerCount: number
  hasWallet: boolean
  networkOk: boolean
}

/** Client-side mirror of the contract rules. The server and the chain re-check. */
export function validateRegistration(input: RegistrationInput): string | null {
  if (!input.hasWallet) {
    return 'Connect Freighter first. Reads work without a wallet; writes do not.'
  }
  if (!input.networkOk) {
    return 'Freighter is not on Testnet. Switch networks before registering.'
  }
  if (!CONTRACT_RE.test(input.target.trim())) {
    return 'Target must be a 56-character contract address starting with C. A G... account cannot be watched.'
  }
  const bounds = validateBounds(input.threshold, input.extendTo)
  if (!bounds.ok) return bounds.message
  if (input.ownerCount >= MAX_POLICIES_PER_OWNER) {
    return `This owner already has ${MAX_POLICIES_PER_OWNER} policies, the contract's TooManyPolicies limit.`
  }
  return null
}
