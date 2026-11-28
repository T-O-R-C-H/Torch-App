'use client'

import { useState } from 'react'
import type { ContractTtl, Policy } from '@torch/sdk'
import { ledgerDuration, shortAddress, truncateMiddle } from '@torch/sdk'
import { EXPLORER_BASE } from '@/lib/constants'
import { keeperNote, policyStateLabel, targetState, targetStateLabel } from '@/lib/status'

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'ember'

const TONES: Record<Tone, string> = {
  neutral: 'border-line bg-surface-2 text-muted',
  ok: 'border-ok/30 bg-ok/10 text-ok',
  warn: 'border-warn/30 bg-warn/10 text-warn',
  bad: 'border-bad/30 bg-bad/10 text-bad',
  ember: 'border-ember/40 bg-ember-soft text-ember',
}

export function Chip({
  tone = 'neutral',
  children,
  title,
  dot = false,
}: {
  tone?: Tone
  children: React.ReactNode
  title?: string
  dot?: boolean
}) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs leading-5 whitespace-nowrap',
        TONES[tone],
      )}
    >
      {dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  )
}

export function Mono({
  children,
  className,
  title,
}: {
  children: React.ReactNode
  className?: string
  title?: string
}) {
  return (
    <span title={title} className={cx('font-mono tabular text-[0.8125rem]', className)}>
      {children}
    </span>
  )
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      title={`${label}: ${value}`}
      aria-label={`${label} ${value}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        } catch {
          setCopied(false)
        }
      }}
      className="rounded border border-line px-1.5 py-0.5 text-[11px] text-muted transition-colors hover:border-muted hover:text-text"
    >
      {copied ? 'Copied' : label}
    </button>
  )
}

export function Address({ value, full = false }: { value: string; full?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Mono>{full ? value : shortAddress(value)}</Mono>
      <CopyButton value={value} label="Copy" />
      {value.startsWith('C') ? (
        <a
          href={`${EXPLORER_BASE}/contract/${value}`}
          target="_blank"
          rel="noreferrer"
          className="text-[11px] text-muted underline decoration-line underline-offset-2 hover:text-ember"
        >
          explorer
        </a>
      ) : (
        <a
          href={`${EXPLORER_BASE}/account/${value}`}
          target="_blank"
          rel="noreferrer"
          className="text-[11px] text-muted underline decoration-line underline-offset-2 hover:text-ember"
        >
          explorer
        </a>
      )}
    </span>
  )
}

export function HashLink({ hash }: { hash: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <a
        href={`${EXPLORER_BASE}/tx/${hash}`}
        target="_blank"
        rel="noreferrer"
        className="font-mono text-[0.8125rem] text-ember underline decoration-ember/30 underline-offset-2 hover:decoration-ember"
      >
        {truncateMiddle(hash, 8, 6)}
      </a>
      <CopyButton value={hash} label="Copy" />
    </span>
  )
}

export function LedgerTime({ ledgers }: { ledgers: number | null | undefined }) {
  if (ledgers === null || ledgers === undefined) {
    return <span className="text-muted">unknown</span>
  }
  const duration = ledgerDuration(ledgers)
  return (
    <span>
      <span className="tabular">{new Intl.NumberFormat('en-US').format(ledgers)}</span>{' '}
      <span className="text-muted">ledgers · {duration.human} approx.</span>
    </span>
  )
}

export function StatusChips({
  policy,
  ttl,
  compact = false,
}: {
  policy: Pick<Policy, 'active' | 'threshold'>
  ttl: ContractTtl | null | undefined
  compact?: boolean
}) {
  const policyLabel = policyStateLabel(policy.active ? 'active' : 'paused')
  const state = targetState(ttl, policy.threshold)
  const note = keeperNote(policy, state)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Chip tone={policy.active ? 'ok' : 'neutral'} dot>
        {policyLabel}
      </Chip>
      <Chip
        tone={state === 'healthy' ? 'ok' : state === 'due' ? 'warn' : state === 'archived' ? 'bad' : 'neutral'}
        dot
      >
        {targetStateLabel(state)}
      </Chip>
      {!compact && note ? <span className="text-xs text-muted">{note}</span> : null}
    </span>
  )
}

export function TtlValue({ ttl }: { ttl: EntryTtlLike | null }) {
  if (ttl === null) return <span className="text-muted">—</span>
  if (ttl.archived) return <span className="text-bad">archived</span>
  return (
    <span>
      <span className="tabular">{new Intl.NumberFormat('en-US').format(ttl.remaining)}</span>
      <span className="text-muted"> / {new Intl.NumberFormat('en-US').format(ttl.liveUntilLedger)}</span>
    </span>
  )
}

type EntryTtlLike = { remaining: number; liveUntilLedger: number; archived: boolean }

export function Card({
  children,
  className,
  as: Component = 'section',
}: {
  children: React.ReactNode
  className?: string
  as?: 'section' | 'div'
}) {
  return (
    <Component className={cx('rounded-lg border border-line bg-surface', className)}>
      {children}
    </Component>
  )
}

export function CardHeader({
  title,
  subtitle,
  right,
}: {
  title: string
  subtitle?: string
  right?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
      <div>
        <h2 className="text-sm font-semibold tracking-wide text-text">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
      </div>
      {right}
    </div>
  )
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string
  htmlFor: string
  hint?: string
  error?: string | null
  children: React.ReactNode
}) {
  const hintId = hint ? `${htmlFor}-hint` : undefined
  const errorId = error ? `${htmlFor}-error` : undefined
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-text">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function ErrorPanel({
  title = 'Could not read the registry',
  message,
  details,
  onRetry,
}: {
  title?: string
  message: string
  details?: string | null
  onRetry?: () => void
}) {
  return (
    <Card className="border-bad/30 bg-bad/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-bad">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-text">{message}</p>
          <p className="mt-1 text-xs text-muted">
            Nothing is displayed as zero when a read fails.
          </p>
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="rounded border border-line px-3 py-1.5 text-sm hover:border-ember hover:text-ember"
          >
            Retry
          </button>
        ) : null}
      </div>
      {details ? (
        <details className="mt-3">
          <summary className="text-xs text-muted">Raw error</summary>
          <pre className="mt-2 overflow-x-auto rounded bg-page p-2 font-mono text-[11px] text-muted">
            {details}
          </pre>
        </details>
      ) : null}
    </Card>
  )
}

export function Loading({ label = 'Reading chain…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-8 text-sm text-muted" role="status">
      <span className="size-3 animate-spin rounded-full border border-muted border-t-transparent" />
      {label}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="text-sm font-medium text-text">{title}</p>
      {children ? <div className="mx-auto mt-1 max-w-xl text-sm text-muted">{children}</div> : null}
    </div>
  )
}
