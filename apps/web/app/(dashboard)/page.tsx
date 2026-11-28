'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { formatNumber, utcTime } from '@torch/sdk'
import { api } from '@/lib/api'
import { CONTRACT_REPO_URL, DOCS_URL, EXPLORER_BASE } from '@/lib/constants'
import { Address, Card, CardHeader, Chip, ErrorPanel, Loading, Mono } from '@/components/ui'

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: React.ReactNode
  hint: string
  tone?: 'ember' | 'warn'
}) {
  return (
    <Card className="p-4">
      <p className="text-xs tracking-wide text-muted uppercase">{label}</p>
      <p
        className={`mt-2 font-mono text-2xl tabular ${
          tone === 'ember' ? 'text-ember' : tone === 'warn' ? 'text-warn' : 'text-text'
        }`}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </Card>
  )
}

export default function OverviewPage() {
  const query = useQuery({
    queryKey: ['registry'],
    queryFn: api.registry,
    refetchInterval: 30_000,
  })

  if (query.isLoading) return <Loading />
  if (query.error) {
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-semibold">Registry overview</h1>
        <ErrorPanel
          message={query.error instanceof Error ? query.error.message : 'Unknown error.'}
          details={null}
          onRetry={() => void query.refetch()}
        />
      </div>
    )
  }
  const data = query.data
  if (!data) return <Loading />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">Registry overview</h1>
          <p className="mt-1 text-sm text-muted">
            Read from Stellar testnet as of ledger {formatNumber(data.latestLedger)} ·{' '}
            {utcTime(query.dataUpdatedAt)}
          </p>
        </div>
        <Chip tone={data.keeperConfigured ? 'ok' : 'warn'} dot>
          {data.keeperConfigured ? 'Keeper configured' : 'No keeper configured'}
        </Chip>
      </div>

      {!data.keeperConfigured ? (
        <Card className="border-warn/30 bg-warn/5 p-4 text-sm">
          <p className="font-medium text-warn">NotInitialized: no keeper address is set.</p>
          <p className="mt-1 text-muted">
            Policies can be read and registered, but no keeper can report extensions. The registry
            admin must call <Mono>set_keeper</Mono>. See the{' '}
            <a className="underline hover:text-ember" href={DOCS_URL} target="_blank" rel="noreferrer">
              keeper guide
            </a>
            .
          </p>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Next policy id"
          value={formatNumber(data.count)}
          hint="count() counts policies ever registered. Ids start at 0 and are never reused."
          tone="ember"
        />
        <Stat
          label="Live policies"
          value={formatNumber(data.livePolicyCount)}
          hint="Policies still on chain, counted by scanning list(). Holes are removed ids."
        />
        <Stat
          label="Due (active)"
          value={formatNumber(data.dueCount)}
          hint="Active policies whose target TTL is at or below threshold. The keeper acts on these."
          tone={data.dueCount > 0 ? 'warn' : undefined}
        />
        <Stat
          label="Paused"
          value={formatNumber(data.pausedCount)}
          hint="Kept and readable, skipped by the keeper. Paused is not protection."
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Registry contract" subtitle="Stellar testnet only" />
          <dl className="divide-y divide-line">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <dt className="text-xs text-muted">Contract id</dt>
              <dd>
                <Address value={data.contractId} />
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <dt className="text-xs text-muted">Network</dt>
              <dd className="flex items-center gap-2">
                <Chip tone="ember">Testnet</Chip>
                <span className="text-xs text-muted">unaudited</span>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <dt className="text-xs text-muted">Keeper</dt>
              <dd>
                {data.keeper ? (
                  <Address value={data.keeper} />
                ) : (
                  <span className="text-sm text-warn">No keeper configured</span>
                )}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <dt className="text-xs text-muted">Admin</dt>
              <dd>
                {data.admin ? (
                  <Address value={data.admin} />
                ) : (
                  <span className="text-sm text-muted">unknown</span>
                )}
              </dd>
            </div>
          </dl>
        </Card>

        <Card>
          <CardHeader title="What this registry does" />
          <div className="space-y-3 px-4 py-4 text-sm text-muted">
            <p>
              A registry that stops Soroban contracts from going dark. Each policy names a target
              contract, a threshold, and an <Mono>extend_to</Mono> floor in ledgers.
            </p>
            <p>
              The keeper reads the declared list, checks instance and Wasm code TTLs over Soroban RPC,
              extends both before either archives, and reports what it did. Whichever clock is shorter
              decides when the contract dies.
            </p>
            <p className="text-xs">
              Extension is permissionless; reporting is not. A report is a signed log, not on-chain
              proof that an extension landed.
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-xs">
              <Link className="text-ember hover:underline" href="/policies">
                View policies
              </Link>
              <a className="text-ember hover:underline" href={CONTRACT_REPO_URL} target="_blank" rel="noreferrer">
                Contract source
              </a>
              <a
                className="text-ember hover:underline"
                href={`${EXPLORER_BASE}/contract/${data.contractId}`}
                target="_blank"
                rel="noreferrer"
              >
                Explorer
              </a>
            </div>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <p className="text-xs text-muted">
          TTLs move with every ledger (~5 seconds). Every value on this page is as of the ledger shown;
          a countdown between fetches is approximate and refetching is what changes the truth.
        </p>
      </Card>
    </div>
  )
}
