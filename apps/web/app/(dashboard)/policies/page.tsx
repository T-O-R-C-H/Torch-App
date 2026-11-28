'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { formatNumber, utcTime } from '@torch/sdk'
import { api } from '@/lib/api'
import { useWallet } from '@/lib/wallet'
import { targetState } from '@/lib/status'
import { PolicyTable } from '@/components/policy-table'
import { Card, Chip, ErrorPanel, Loading, Mono } from '@/components/ui'

type Filter = 'all' | 'mine' | 'due' | 'paused'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'mine', label: 'Mine' },
  { key: 'due', label: 'Due' },
  { key: 'paused', label: 'Paused' },
]

export default function PoliciesPage() {
  const router = useRouter()
  const wallet = useWallet()
  const [page, setPage] = useState(0)
  const [filter, setFilter] = useState<Filter>('all')
  const [lookup, setLookup] = useState('')

  const query = useQuery({
    queryKey: ['policies', page],
    queryFn: () => api.policies(page),
    refetchInterval: 20_000,
  })

  const ttls = useMemo(
    () => new Map((query.data?.ttls ?? []).map((ttl) => [ttl.target, ttl])),
    [query.data],
  )

  const filtered = useMemo(() => {
    const rows = query.data?.policies ?? []
    if (filter === 'all') return rows
    if (filter === 'paused') return rows.filter((policy) => !policy.active)
    if (filter === 'mine') {
      if (!wallet.address) return []
      return rows.filter((policy) => policy.owner === wallet.address)
    }
    return rows.filter(
      (policy) =>
        policy.active && targetState(ttls.get(policy.target) ?? null, policy.threshold) === 'due',
    )
  }, [filter, query.data, ttls, wallet.address])

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.count / query.data.limit)) : 1

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">Policies</h1>
          <p className="mt-1 text-sm text-muted">
            {query.data ? (
              <>
                {formatNumber(query.data.policies.length)} rows on this page · next policy id{' '}
                {formatNumber(query.data.count)} · page {query.data.page + 1} of {totalPages} · as of{' '}
                {utcTime(query.data.fetchedAt)}
              </>
            ) : (
              'Reading chain…'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/register"
            className="rounded border border-ember/50 bg-ember-soft px-3 py-1.5 text-sm text-ember hover:border-ember"
          >
            Register a target
          </Link>
          <form
            className="flex items-center gap-1"
            onSubmit={(event) => {
              event.preventDefault()
              if (/^\d+$/.test(lookup.trim())) router.push(`/policies/${lookup.trim()}`)
            }}
          >
            <label htmlFor="policy-id" className="sr-only">
              Look up policy by id
            </label>
            <input
              id="policy-id"
              inputMode="numeric"
              placeholder="id"
              value={lookup}
              onChange={(event) => setLookup(event.target.value)}
              className="w-20 rounded border border-line bg-surface-2 px-2 py-1.5 font-mono text-sm text-text placeholder:text-muted"
            />
            <button
              type="submit"
              className="rounded border border-line px-2 py-1.5 text-sm text-muted hover:border-ember hover:text-ember"
            >
              Go
            </button>
          </form>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            aria-pressed={filter === item.key}
            className={`rounded-full border px-3 py-1 text-xs ${
              filter === item.key
                ? 'border-ember/50 bg-ember-soft text-ember'
                : 'border-line text-muted hover:text-text'
            }`}
          >
            {item.label}
          </button>
        ))}
        {filter === 'mine' && !wallet.address ? (
          <span className="text-xs text-muted">Connect a wallet to filter by owner.</span>
        ) : null}
        <span className="ml-auto text-xs text-muted">
          Filters apply to this page only. Use the id lookup for a known policy.
        </span>
      </div>

      <Card>
        {query.isLoading ? (
          <Loading />
        ) : query.error ? (
          <div className="p-4">
            <ErrorPanel
              message={query.error instanceof Error ? query.error.message : 'Unknown error.'}
              onRetry={() => void query.refetch()}
            />
          </div>
        ) : (
          <PolicyTable policies={filtered} ttls={ttls} />
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((value) => Math.max(0, value - 1))}
            className="rounded border border-line px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={!query.data || page + 1 >= totalPages}
            onClick={() => setPage((value) => value + 1)}
            className="rounded border border-line px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Next
          </button>
          <span className="text-xs text-muted">
            Page {page + 1} · <Mono>list(page, 50)</Mono> is zero-indexed
          </span>
        </div>
        <Chip tone="neutral">Removed ids leave gaps; ids are never reused</Chip>
      </div>
    </div>
  )
}
