export type AlertPayload = {
  type: 'extended' | 'failed' | 'archived'
  policyId: number
  target: string
  txHash?: string
  ledger?: number
  remainingBefore?: number
  error?: string
  at: string
}

/** A dead webhook must never block an extension. One retry at most. */
export async function sendAlert(url: string | undefined, payload: AlertPayload): Promise<void> {
  if (!url) return
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000),
      })
      return
    } catch {
      // Log-free by design: the caller logs the extension. Never include secrets.
    }
  }
}
