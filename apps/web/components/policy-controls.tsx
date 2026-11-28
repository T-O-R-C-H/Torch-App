'use client'

import { useEffect, useState } from 'react'
import type { Policy } from '@torch/sdk'
import { formatNumber, validateBounds } from '@torch/sdk'
import { api, ApiError, type PrepareAction, type PrepareResponse } from '@/lib/api'
import { useWallet } from '@/lib/wallet'
import { Card, CardHeader, Chip, Field, HashLink, Mono } from './ui'

type Phase = 'idle' | 'preparing' | 'signing' | 'submitting'

function feeText(fee: string): string {
  const stroops = Number(fee)
  if (!Number.isFinite(stroops)) return `${fee} stroops`
  return `${(stroops / 10_000_000).toFixed(7)} XLM (${formatNumber(stroops)} stroops)`
}

export function PolicyControls({
  policy,
  onChanged,
}: {
  policy: Policy
  onChanged: () => void
}) {
  const wallet = useWallet()
  const [threshold, setThreshold] = useState(String(policy.threshold))
  const [extendTo, setExtendTo] = useState(String(policy.extendTo))
  const [formError, setFormError] = useState<string | null>(null)
  const [action, setAction] = useState<PrepareAction | null>(null)
  const [prepared, setPrepared] = useState<PrepareResponse | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<{ message: string; details: string | null } | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)

  useEffect(() => {
    setThreshold(String(policy.threshold))
    setExtendTo(String(policy.extendTo))
  }, [policy.threshold, policy.extendTo])

  const isOwner = wallet.address !== null && wallet.address === policy.owner
  const canWrite = isOwner && wallet.status === 'connected' && phase === 'idle'

  if (!isOwner) {
    return (
      <Card>
        <CardHeader title="Owner controls" subtitle="Only the policy owner can change this policy" />
        <div className="px-4 py-4 text-sm text-muted">
          {wallet.address ? (
            <p>
              The connected wallet is <Mono>{wallet.address.slice(0, 8)}…</Mono>, not the owner.{' '}
              <Mono>{policy.owner.slice(0, 8)}…</Mono> holds the authorization for update, pause,
              resume and remove.
            </p>
          ) : (
            <p>
              Reads work without a wallet. To manage this policy, connect the Freighter account that
              owns it. The contract authenticates the owner; the dashboard cannot act for it.
            </p>
          )}
          <p className="mt-2 text-xs">
            Changing the target or owner is not possible with <Mono>update</Mono>. Remove the policy
            and register again; that produces a new id.
          </p>
        </div>
      </Card>
    )
  }

  async function prepare(next: PrepareAction) {
    setPhase('preparing')
    setError(null)
    setSuccess(null)
    try {
      const result = await api.prepare(next)
      setPrepared(result)
      setAction(next)
    } catch (caught) {
      setError({
        message: caught instanceof Error ? caught.message : 'Simulation failed.',
        details: caught instanceof ApiError ? caught.details : null,
      })
    } finally {
      setPhase('idle')
    }
  }

  async function confirm() {
    if (!prepared) return
    setError(null)
    setPhase('signing')
    try {
      const signed = await wallet.sign(prepared.xdr, prepared.networkPassphrase)
      setPhase('submitting')
      const result = await api.submit(signed)
      if (result.status === 'SUCCESS') {
        setSuccess(result.hash)
        setPrepared(null)
        setAction(null)
        setConfirmRemove(false)
        onChanged()
      } else if (result.status === 'PENDING') {
        setError({
          message: `Status unknown after 30s. Check tx ${result.hash} on the explorer; do not resubmit blindly.`,
          details: null,
        })
        setPrepared(null)
      } else {
        setError({ message: `The transaction failed on chain: ${result.hash}`, details: null })
        setPrepared(null)
        onChanged()
      }
    } catch (caught) {
      setError({
        message: caught instanceof Error ? caught.message : 'Signing or submission failed.',
        details: null,
      })
    } finally {
      setPhase('idle')
    }
  }

  function prepareUpdate() {
    const thresholdValue = Number(threshold)
    const extendValue = Number(extendTo)
    const check = validateBounds(thresholdValue, extendValue)
    if (!check.ok) {
      setFormError(check.message)
      return
    }
    setFormError(null)
    void prepare({
      action: 'update',
      address: wallet.address as string,
      policyId: policy.id,
      threshold: thresholdValue,
      extendTo: extendValue,
    })
  }

  return (
    <Card>
      <CardHeader
        title="Owner controls"
        subtitle="Every action is simulated first. Nothing is signed until the network accepts the simulation."
        right={
          wallet.status === 'wrong-network' ? (
            <Chip tone="bad">Switch Freighter to Testnet</Chip>
          ) : null
        }
      />

      <div className="space-y-5 px-4 py-4">
        {wallet.status !== 'connected' ? (
          <p className="text-sm text-warn">
            Freighter must be connected on Testnet before any write. Reads stay visible.
          </p>
        ) : null}

        <div>
          <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Bounds</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <Field
              label="Threshold (ledgers)"
              htmlFor="control-threshold"
              hint="Act when remaining TTL is at or below this."
              error={formError}
            >
              <input
                id="control-threshold"
                type="number"
                min={100}
                step={1}
                value={threshold}
                onChange={(event) => setThreshold(event.target.value)}
                className="w-full rounded border border-line bg-surface-2 px-3 py-2 font-mono text-sm"
                aria-describedby={formError ? 'control-threshold-error' : undefined}
              />
            </Field>
            <Field
              label="Extend to (ledgers)"
              htmlFor="control-extend-to"
              hint="An absolute floor from the current ledger, not an increment. Max 3,110,400."
            >
              <input
                id="control-extend-to"
                type="number"
                min={101}
                step={1}
                value={extendTo}
                onChange={(event) => setExtendTo(event.target.value)}
                className="w-full rounded border border-line bg-surface-2 px-3 py-2 font-mono text-sm"
              />
            </Field>
          </div>
          <p className="mt-2 text-xs text-muted">
            <Mono>update</Mono> can only change bounds. Target and owner are fixed.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canWrite}
              onClick={prepareUpdate}
              className="rounded border border-line px-3 py-1.5 text-sm hover:border-ember hover:text-ember disabled:opacity-40"
            >
              Simulate update
            </button>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() =>
                void prepare({
                  action: policy.active ? 'pause' : 'resume',
                  address: wallet.address as string,
                  policyId: policy.id,
                })
              }
              className="rounded border border-line px-3 py-1.5 text-sm hover:border-ember hover:text-ember disabled:opacity-40"
            >
              Simulate {policy.active ? 'pause' : 'resume'}
            </button>
            {!confirmRemove ? (
              <button
                type="button"
                disabled={!canWrite}
                onClick={() => setConfirmRemove(true)}
                className="rounded border border-bad/40 px-3 py-1.5 text-sm text-bad hover:border-bad disabled:opacity-40"
              >
                Remove policy…
              </button>
            ) : null}
          </div>
        </div>

        {confirmRemove ? (
          <div className="rounded border border-bad/40 bg-bad/5 p-3">
            <p className="text-sm font-medium text-bad">
              Remove #{policy.id} permanently?
            </p>
            <p className="mt-1 text-xs text-muted">
              The id is retired forever and will never resolve to a policy again. The target contract
              is untouched. Changing a target later means remove + register, producing a new id.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={!canWrite}
                onClick={() => {
                  setConfirmRemove(false)
                  void prepare({
                    action: 'remove',
                    address: wallet.address as string,
                    policyId: policy.id,
                  })
                }}
                className="rounded border border-bad px-3 py-1.5 text-sm text-bad disabled:opacity-40"
              >
                Simulate removal
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                className="rounded border border-line px-3 py-1.5 text-sm text-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {prepared && action ? (
          <div className="rounded border border-ember/40 bg-ember-soft/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-ember">Simulation accepted</h3>
              <Chip tone="ember">{action.action}</Chip>
            </div>
            <p className="mt-1 text-sm text-text">{prepared.summary}</p>
            <p className="mt-1 text-xs text-muted">Fee: {feeText(prepared.fee)}</p>
            <p className="mt-1 text-xs text-muted">
              Simulation is not success. The chain changes only after your signature and a SUCCESS
              result.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={phase !== 'idle'}
                onClick={() => void confirm()}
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
                disabled={phase !== 'idle'}
                onClick={() => {
                  setPrepared(null)
                  setAction(null)
                }}
                className="rounded border border-line px-3 py-1.5 text-sm text-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {phase === 'preparing' ? <p className="text-xs text-muted">Simulating…</p> : null}

        {success ? (
          <div className="rounded border border-ok/30 bg-ok/5 p-3 text-sm">
            <p className="text-ok">Transaction succeeded.</p>
            <p className="mt-1">
              <HashLink hash={success} />
            </p>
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
          </div>
        ) : null}
      </div>
    </Card>
  )
}
