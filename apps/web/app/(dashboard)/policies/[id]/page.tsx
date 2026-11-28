'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { formatNumber, ledgerDuration, utcTime } from '@torch/sdk'
import { api, ApiError } from '@/lib/api'
import { useWallet } from '@/lib/wallet'
import { targetState, targetStateLabel } from '@/lib/status'
import { HistoryTable } from '@/components/history-table'
import { PolicyControls } from '@/components/policy-controls'
import {
  Address,
  Card,
  CardHeader,
  Chip,
  ErrorPanel,
  Loading,
  Mono,
  StatusChips,
  TtlValue,
} from '@/components/ui'

function Removed({ id }: { id: number }) {
  return (
    <Card className="border-warn/30 bg-warn/5 p-5">
      <h1 className="text-lg font-semibold text-warn">Removed or never existed</h1>
      <p className="mt-2 max-w-2xl text-sm">
        Policy <Mono>#{id}</Mono> does not resolve. Ids start at 0 and are never reused, so a removed
        policy leaves a permanent hole; this id will never point at another team&apos;s contract.
      </p>
      <p className="mt-2 text-xs text-muted">
        There is no cached copy to show: the registry is the source of truth. If you followed a stale
        link, the policy may have been removed by its owner.
      </p>
      <Link href="/policies" className="mt-4 inline-block text-sm text-ember hover:underline">
        Back to policies
      </Link>
    </Card>
  )
}

export default function PolicyDetailPage() {
  const params = useParams<{ id: string }>()
  const id = Number(params.id)
  const wallet = useWallet()
  const queryClient = useQueryClient()

  const policyQuery = useQuery({
    queryKey: ['policy', id],
    queryFn: () => api.policy(id),
    enabled: Number.isInteger(id) && id >= 0,
    refetchInterval: 15_000,
  })
  const registryQuery = useQuery({
    queryKey: ['registry'],
    queryFn: api.registry,
    refetchInterval: 30_000,
    retry: 1,
  })
  const historyQuery = useQuery({
    queryKey: ['history', id],
    queryFn: () => api.history(id),
    enabled: Number.isInteger(id) && id >= 0,
    staleTime: 15_000,
  })

  if (!Number.isInteger(id) || id < 0) return <Removed id={Number.isNaN(id) ? 0 : id} />
  if (policyQuery.isLoading) return <Loading />
  if (policyQuery.error) {
    if (policyQuery.error instanceof ApiError && policyQuery.error.status === 404) {
      return <Removed id={id} />
    }
    return (
      <ErrorPanel
        title={`Could not read policy #${id}`}
        message={
          policyQuery.error instanceof Error ? policyQuery.error.message : 'Unknown error.'
        }
        details={policyQuery.error instanceof ApiError ? policyQuery.error.details : null}
        onRetry={() => void policyQuery.refetch()}
      />
    )
  }

  const { policy, ttl, fetchedAt } = policyQuery.data!
  const state = targetState(ttl, policy.threshold)
  const keeper = registryQuery.data?.keeper ?? null

  function refresh() {
    void policyQuery.refetch()
    void historyQuery.refetch()
    void queryClient.invalidateQueries({ queryKey: ['policies'] })
    void queryClient.invalidateQueries({ queryKey: ['registry'] })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-lg font-semibold">Policy #{policy.id}</h1>
            <StatusChips policy={policy} ttl={ttl} compact />
            {wallet.address === policy.owner ? <Chip tone="ember">Your policy</Chip> : null}
          </div>
          <p className="mt-1 text-sm text-muted">
            As of ledger {formatNumber(ttl.latestLedger)} · fetched {utcTime(fetchedAt)}
          </p>
        </div>
        <Link href="/policies" className="text-sm text-muted hover:text-ember">
          ← All policies
        </Link>
      </div>

      {state === 'archived' || ttl.archived ? (
        <Card className="border-bad/40 bg-bad/5 p-4">
          <p className="text-sm font-medium text-bad">
            The target has no live instance, or its Wasm code entry is archived.
          </p>
          <p className="mt-1 text-sm text-muted">
            Torch cannot restore an archived contract. Restoring is a different operation and is out
            of scope. {policy.active ? 'The keeper refuses to extend it.' : 'Pausing does not change this.'}
          </p>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="TTL clocks" subtitle="Whichever is shorter decides" />
          <dl className="divide-y divide-line text-sm">
            <div className="px-4 py-2.5">
              <dt className="flex justify-between text-xs text-muted">
                <span>Instance</span>
                <span>remaining / live until</span>
              </dt>
              <dd className="mt-1 font-mono text-[0.8125rem]">
                <TtlValue ttl={ttl.instance} />
              </dd>
            </div>
            <div className="px-4 py-2.5">
              <dt className="flex justify-between text-xs text-muted">
                <span>Wasm code</span>
                <span>remaining / live until</span>
              </dt>
              <dd className="mt-1 font-mono text-[0.8125rem]">
                <TtlValue ttl={ttl.code} />
              </dd>
            </div>
            <div className="px-4 py-2.5">
              <dt className="text-xs text-muted">Effective remaining</dt>
              <dd className="mt-1">
                {ttl.effectiveRemaining === null ? (
                  <span className="text-sm text-warn">unknown — the TTL read did not return a value</span>
                ) : (
                  <>
                    <span className="font-mono text-lg tabular">
                      {formatNumber(ttl.effectiveRemaining)}
                    </span>{' '}
                    <span className="text-xs text-muted">
                      ledgers · {ledgerDuration(ttl.effectiveRemaining).human} approx.
                    </span>
                  </>
                )}
              </dd>
            </div>
            <div className="px-4 py-2.5 text-xs text-muted">
              {ttl.wasmHash ? (
                <>
                  Code hash <Mono title={ttl.wasmHash}>{ttl.wasmHash.slice(0, 16)}…</Mono>
                </>
              ) : (
                'No Wasm hash: the executable is not a Wasm contract (for example a Stellar Asset Contract).'
              )}
            </div>
          </dl>
        </Card>

        <Card>
          <CardHeader title="Bounds" subtitle="Declared by the owner, enforced by the contract" />
          <dl className="divide-y divide-line text-sm">
            <div className="px-4 py-3">
              <dt className="text-xs text-muted">Act at or below</dt>
              <dd className="mt-1">
                <span className="font-mono text-lg">{formatNumber(policy.threshold)}</span>{' '}
                <span className="text-xs text-muted">
                  ledgers · {ledgerDuration(policy.threshold).human} approx.
                </span>
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-xs text-muted">Extend to (absolute floor)</dt>
              <dd className="mt-1">
                <span className="font-mono text-lg">{formatNumber(policy.extendTo)}</span>{' '}
                <span className="text-xs text-muted">
                  ledgers · {ledgerDuration(policy.extendTo).human} approx.
                </span>
              </dd>
            </div>
            <div className="px-4 py-3 text-xs text-muted">
              Registered at ledger <Mono>{formatNumber(policy.registeredAt)}</Mono>. Ledger durations
              assume ~5 seconds per ledger and are approximate.
            </div>
          </dl>
        </Card>

        <Card>
          <CardHeader title="Keeper" subtitle="Reading and reporting are separate permissions" />
          <dl className="divide-y divide-line text-sm">
            <div className="px-4 py-3">
              <dt className="text-xs text-muted">Configured keeper</dt>
              <dd className="mt-1">
                {registryQuery.isLoading ? (
                  <span className="text-xs text-muted">reading…</span>
                ) : keeper ? (
                  <Address value={keeper} />
                ) : (
                  <span className="text-sm text-warn">Not configured (NotInitialized)</span>
                )}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-xs text-muted">Last reported ledger</dt>
              <dd className="mt-1">
                {policy.lastReported === 0 ? (
                  <span className="text-sm text-muted">Never reported</span>
                ) : (
                  <>
                    <Mono>{formatNumber(policy.lastReported)}</Mono>{' '}
                    <span className="text-xs text-muted">
                      ({ledgerDuration(Math.max(0, ttl.latestLedger - policy.lastReported)).human}{' '}
                      ago approx.)
                    </span>
                  </>
                )}
              </dd>
            </div>
            <div className="px-4 py-3 text-xs text-muted">
              Reported by the keeper. A report is a signed log, not on-chain proof that an extension
              landed.
            </div>
          </dl>
        </Card>
      </div>

      <Card>
        <CardHeader title="Policy record" />
        <dl className="grid gap-x-6 gap-y-2 px-4 py-3 text-sm sm:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-xs text-muted">Owner</dt>
            <dd>
              <Address value={policy.owner} />
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-xs text-muted">Target</dt>
            <dd>
              <Address value={policy.target} />
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-xs text-muted">Policy state</dt>
            <dd>
              <Chip tone={policy.active ? 'ok' : 'neutral'} dot>
                {policy.active ? 'Active' : 'Paused'}
              </Chip>
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-xs text-muted">Target state</dt>
            <dd>
              <Chip
                tone={
                  state === 'healthy' ? 'ok' : state === 'due' ? 'warn' : state === 'archived' ? 'bad' : 'neutral'
                }
                dot
              >
                {targetStateLabel(state)}
              </Chip>
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-xs text-muted">Keeper action</dt>
            <dd className="text-xs">
              {!policy.active
                ? 'skipped while paused'
                : state === 'due'
                  ? 'due now'
                  : state === 'healthy'
                    ? 'none required'
                    : state === 'archived'
                      ? 'refused (archived)'
                      : 'unknown'}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-xs text-muted">Id reuse</dt>
            <dd className="text-xs text-muted">Never; ids increase</dd>
          </div>
        </dl>
      </Card>

      <PolicyControls policy={policy} onChanged={refresh} />

      <HistoryTable history={historyQuery.data} lastReported={policy.lastReported} />

      <Card className="p-4">
        <details>
          <summary className="text-sm text-muted">Raw registry get({policy.id}) result</summary>
          <pre className="mt-2 overflow-x-auto rounded bg-page p-3 font-mono text-[11px] text-muted">
            {JSON.stringify({ policy, ttl }, null, 2)}
          </pre>
        </details>
        <p className="mt-3 text-xs text-muted">
          Chain state is the source of truth. This dashboard does not keep a local policy database;
          Postgres is a display cache for extension history only.
        </p>
      </Card>
    </div>
  )
}
