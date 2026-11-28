'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useState } from 'react'
import {
  MAX_EXTEND,
  MAX_POLICIES_PER_OWNER,
  MIN_THRESHOLD,
  formatNumber,
  ledgerDuration,
} from '@torch/sdk'
import { api, ApiError, type PrepareResponse } from '@/lib/api'
import { validateRegistration } from '@/lib/register'
import { useWallet } from '@/lib/wallet'
import {
  Card,
  CardHeader,
  Chip,
  ErrorPanel,
  Field,
  HashLink,
  Loading,
  Mono,
} from '@/components/ui'

export default function RegisterPage() {
  const wallet = useWallet()
  const [target, setTarget] = useState('')
  const [threshold, setThreshold] = useState('1000')
  const [extendTo, setExtendTo] = useState('2000000')
  const [formError, setFormError] = useState<string | null>(null)
  const [prepared, setPrepared] = useState<PrepareResponse | null>(null)
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'signing' | 'submitting'>('idle')
  const [error, setError] = useState<{ message: string; details: string | null } | null>(null)
  const [result, setResult] = useState<{ hash: string; id: number } | null>(null)

  const ownerQuery = useQuery({
    queryKey: ['owner-policies', wallet.address],
    queryFn: () => api.ownerPolicies(wallet.address as string),
    enabled: Boolean(wallet.address),
    refetchInterval: 30_000,
  })

  const ownerCount = ownerQuery.data?.count ?? 0
  const thresholdValue = Number(threshold)
  const extendValue = Number(extendTo)

  function validate(): string | null {
    return validateRegistration({
      target,
      threshold: thresholdValue,
      extendTo: extendValue,
      ownerCount,
      hasWallet: Boolean(wallet.address),
      networkOk: wallet.status === 'connected',
    })
  }

  async function simulate() {
    const message = validate()
    if (message) {
      setFormError(message)
      return
    }
    setFormError(null)
    setError(null)
    setResult(null)
    setPhase('preparing')
    try {
      const response = await api.prepare({
        action: 'register',
        address: wallet.address as string,
        target: target.trim(),
        threshold: thresholdValue,
        extendTo: extendValue,
      })
      setPrepared(response)
    } catch (caught) {
      setError({
        message: caught instanceof Error ? caught.message : 'Simulation failed.',
        details: caught instanceof ApiError ? caught.details : null,
      })
    } finally {
      setPhase('idle')
    }
  }

  async function signAndSubmit() {
    if (!prepared) return
    setError(null)
    setPhase('signing')
    try {
      const signed = await wallet.sign(prepared.xdr, prepared.networkPassphrase)
      setPhase('submitting')
      const submitted = await api.submit(signed)
      if (submitted.status === 'SUCCESS') {
        const registry = await api.registry()
        setResult({ hash: submitted.hash, id: registry.count - 1 })
        setPrepared(null)
        void ownerQuery.refetch()
      } else if (submitted.status === 'PENDING') {
        setError({
          message: `Submitted, but the result is still unknown after 30s. Check tx ${submitted.hash} on the explorer; do not resubmit blindly.`,
          details: null,
        })
        setPrepared(null)
      } else {
        setError({
          message: `The transaction failed on chain. Tx ${submitted.hash}.`,
          details: null,
        })
        setPrepared(null)
      }
    } catch (caught) {
      setError({
        message: caught instanceof Error ? caught.message : 'Signing failed.',
        details: null,
      })
    } finally {
      setPhase('idle')
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Register a target</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          A policy declares when the keeper should act and how far to extend. The contract checks the
          bounds; this form checks them before simulation so you never sign a rejected transaction.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Policy"
            subtitle="Owner is the connected wallet and is not editable"
            right={<Chip tone="ember">Testnet</Chip>}
          />
          <div className="space-y-4 px-4 py-4">
            {!wallet.address ? (
              <div className="rounded border border-warn/30 bg-warn/5 p-3 text-sm">
                <p className="text-warn">No wallet connected.</p>
                <p className="mt-1 text-xs text-muted">
                  Reads work without a wallet. Registering needs Freighter, because the contract
                  authenticates the owner.
                </p>
                <button
                  type="button"
                  onClick={() => void wallet.connect()}
                  className="mt-2 rounded border border-ember/50 bg-ember-soft px-3 py-1.5 text-xs text-ember"
                >
                  Connect Freighter
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-surface-2 px-3 py-2 text-sm">
                <span className="text-muted">Owner</span>
                <Mono>{wallet.address}</Mono>
              </div>
            )}

            <Field
              label="Target contract address"
              htmlFor="target"
              hint="Must be a C... contract. Two owners may watch the same target, and a contract may watch itself. A live instance is not checked here."
              error={formError && formError.includes('Target') ? formError : null}
            >
              <input
                id="target"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="C..."
                spellCheck={false}
                autoComplete="off"
                aria-describedby={formError ? 'target-error' : 'target-hint'}
                className="w-full rounded border border-line bg-surface-2 px-3 py-2 font-mono text-sm placeholder:text-muted"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Threshold (ledgers)"
                htmlFor="threshold"
                hint={`Act when remaining TTL ≤ threshold. Minimum ${formatNumber(MIN_THRESHOLD)}.`}
              >
                <input
                  id="threshold"
                  type="number"
                  min={MIN_THRESHOLD}
                  step={1}
                  value={threshold}
                  onChange={(event) => setThreshold(event.target.value)}
                  className="w-full rounded border border-line bg-surface-2 px-3 py-2 font-mono text-sm"
                />
                <p className="text-xs text-muted">
                  {Number.isFinite(thresholdValue) && thresholdValue > 0
                    ? `≈ ${ledgerDuration(thresholdValue).human}`
                    : 'enter a whole number of ledgers'}
                </p>
              </Field>
              <Field
                label="Extend to (ledgers)"
                htmlFor="extendTo"
                hint={`An absolute floor from the current ledger, not an increment. Max ${formatNumber(MAX_EXTEND)}.`}
              >
                <input
                  id="extendTo"
                  type="number"
                  min={MIN_THRESHOLD + 1}
                  max={MAX_EXTEND}
                  step={1}
                  value={extendTo}
                  onChange={(event) => setExtendTo(event.target.value)}
                  className="w-full rounded border border-line bg-surface-2 px-3 py-2 font-mono text-sm"
                />
                <p className="text-xs text-muted">
                  {Number.isFinite(extendValue) && extendValue > 0
                    ? `≈ ${ledgerDuration(extendValue).human}`
                    : 'enter a whole number of ledgers'}
                </p>
              </Field>
            </div>

            {formError && !formError.includes('Target') ? (
              <p role="alert" className="text-sm text-bad">
                {formError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void simulate()}
                disabled={phase !== 'idle'}
                className="rounded bg-ember px-3 py-2 text-sm font-medium text-page disabled:opacity-50"
              >
                {phase === 'preparing' ? 'Simulating…' : 'Simulate registration'}
              </button>
              <span className="text-xs text-muted">
                Simulation checks the contract rules. It does not register anything.
              </span>
            </div>

            {prepared ? (
              <div className="rounded border border-ember/40 bg-ember-soft/40 p-3">
                <h2 className="text-sm font-medium text-ember">Simulation accepted</h2>
                <p className="mt-1 text-sm">{prepared.summary}</p>
                <p className="mt-1 text-xs text-muted">
                  Fee: {(Number(prepared.fee) / 10_000_000).toFixed(7)} XLM (
                  {formatNumber(Number(prepared.fee))} stroops)
                </p>
                <p className="mt-1 text-xs text-muted">
                  The new policy uses the next id. The id appears after a SUCCESS result, not before.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void signAndSubmit()}
                    disabled={phase !== 'idle'}
                    className="rounded bg-ember px-3 py-1.5 text-sm font-medium text-page disabled:opacity-50"
                  >
                    {phase === 'signing'
                      ? 'Waiting for Freighter…'
                      : phase === 'submitting'
                        ? 'Submitting…'
                        : 'Sign with Freighter'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrepared(null)}
                    disabled={phase !== 'idle'}
                    className="rounded border border-line px-3 py-1.5 text-sm text-muted"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}

            {result ? (
              <div className="rounded border border-ok/30 bg-ok/5 p-3 text-sm">
                <p className="text-ok">Policy registered on testnet.</p>
                <p className="mt-1">
                  New id: <Mono>#{result.id}</Mono>
                </p>
                <p className="mt-1">
                  Tx: <HashLink hash={result.hash} />
                </p>
                <Link href={`/policies/${result.id}`} className="mt-2 inline-block text-ember hover:underline">
                  Open policy #{result.id} →
                </Link>
              </div>
            ) : null}

            {error ? (
              <div className="rounded border border-bad/40 bg-bad/5 p-3">
                <p className="text-sm text-bad">{error.message}</p>
                {error.details ? (
                  <details className="mt-2">
                    <summary className="text-xs text-muted">Raw error</summary>
                    <pre className="mt-1 overflow-x-auto rounded bg-page p-2 font-mono text-[11px] text-muted">
                      {error.details}
                    </pre>
                  </details>
                ) : null}
                <p className="mt-2 text-xs text-muted">Your form values were kept.</p>
              </div>
            ) : null}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Your policies" subtitle="From list_by_owner, bounded at 20" />
            <div className="px-4 py-4 text-sm">
              {!wallet.address ? (
                <p className="text-muted">Connect a wallet to see its policy count.</p>
              ) : ownerQuery.isLoading ? (
                <Loading label="Reading your policies…" />
              ) : ownerQuery.error ? (
                <ErrorPanel
                  message={
                    ownerQuery.error instanceof Error ? ownerQuery.error.message : 'Unknown error.'
                  }
                  onRetry={() => void ownerQuery.refetch()}
                />
              ) : (
                <>
                  <p>
                    <span className="font-mono text-2xl">{ownerCount}</span>{' '}
                    <span className="text-muted">of {MAX_POLICIES_PER_OWNER} allowed</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {ownerCount >= MAX_POLICIES_PER_OWNER
                      ? 'The contract will reject a new register with TooManyPolicies until one is removed.'
                      : 'The cap is per owner. Removing a policy frees a slot; the id is not reused.'}
                  </p>
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="What registration does not check" />
            <ul className="space-y-2 px-4 py-4 text-xs text-muted">
              <li>
                The contract does not verify that the target is a contract, and does not deduplicate
                targets. This dashboard requires a C... address but cannot prove a live instance until
                it reads the TTL.
              </li>
              <li>
                Registration does not extend anything. Extension happens when the keeper sees the
                policy due, or when anyone sends an extension transaction.
              </li>
              <li>
                Testnet only. The registry is unaudited and holds no funds. There is nothing to pay.
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
