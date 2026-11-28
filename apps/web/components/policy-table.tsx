'use client'

import Link from 'next/link'
import type { ContractTtl, Policy } from '@torch/sdk'
import { formatNumber, shortAddress } from '@torch/sdk'
import { Address, Chip, Empty, Mono, StatusChips, TtlValue } from './ui'

function LastReported({ ledger }: { ledger: number }) {
  if (ledger === 0) return <span className="text-muted">never</span>
  return <Mono>{formatNumber(ledger)}</Mono>
}

export function PolicyTable({
  policies,
  ttls,
}: {
  policies: Policy[]
  ttls: Map<string, ContractTtl>
}) {
  if (policies.length === 0) {
    return (
      <Empty title="No policies on this page">
        Pages are zero-indexed and removed ids leave gaps, so a page can be empty even when{' '}
        <Mono>count()</Mono> is larger. Try another page or look up an id.
      </Empty>
    )
  }

  return (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">
            Watch policies with policy state, target state and effective TTL
          </caption>
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th scope="col" className="px-4 py-2 font-medium">Id</th>
              <th scope="col" className="px-4 py-2 font-medium">Target</th>
              <th scope="col" className="px-4 py-2 font-medium">Owner</th>
              <th scope="col" className="px-4 py-2 font-medium">Policy · target</th>
              <th scope="col" className="px-4 py-2 font-medium">Effective TTL</th>
              <th scope="col" className="px-4 py-2 font-medium">Bounds</th>
              <th scope="col" className="px-4 py-2 font-medium">Last reported</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {policies.map((policy) => {
              const ttl = ttls.get(policy.target)
              return (
                <tr key={policy.id} className="align-top hover:bg-surface-2/50">
                  <td className="px-4 py-3">
                    <Link href={`/policies/${policy.id}`} className="font-mono text-ember hover:underline">
                      #{policy.id}
                    </Link>
                  </td>
                  <td className="max-w-[220px] px-4 py-3">
                    <Mono title={policy.target}>{shortAddress(policy.target)}</Mono>
                    <div className="mt-1">
                      <Chip tone={ttl?.archived ? 'bad' : 'neutral'}>
                        {ttl ? (ttl.archived ? 'dead' : 'live') : 'unknown'}
                      </Chip>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Mono title={policy.owner}>{shortAddress(policy.owner)}</Mono>
                  </td>
                  <td className="px-4 py-3">
                    <StatusChips policy={policy} ttl={ttl} />
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <span className="text-xs text-muted">effective </span>
                      {ttl && ttl.effectiveRemaining !== null ? (
                        <span className="font-mono tabular">
                          {formatNumber(ttl.effectiveRemaining)}
                          {ttl.archived ? <span className="text-bad"> archived</span> : null}
                        </span>
                      ) : (
                        <span className="text-muted">unknown</span>
                      )}
                    </div>
                    <div className="mt-1 text-[11px] text-muted">
                      instance {ttl ? <TtlValue ttl={ttl.instance} /> : 'unknown'}
                    </div>
                    <div className="text-[11px] text-muted">
                      code {ttl ? <TtlValue ttl={ttl.code} /> : 'unknown'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div>
                      <span className="text-muted">at</span> <Mono>{formatNumber(policy.threshold)}</Mono>
                    </div>
                    <div>
                      <span className="text-muted">to</span> <Mono>{formatNumber(policy.extendTo)}</Mono>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <LastReported ledger={policy.lastReported} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-line lg:hidden">
        {policies.map((policy) => {
          const ttl = ttls.get(policy.target)
          return (
            <li key={policy.id} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/policies/${policy.id}`} className="font-mono text-ember">
                  #{policy.id}
                </Link>
                <StatusChips policy={policy} ttl={ttl} compact />
              </div>
              <div className="mt-2 space-y-1 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Target</span>
                  <Address value={policy.target} />
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Owner</span>
                  <Mono>{shortAddress(policy.owner)}</Mono>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Effective TTL</span>
                  <span>
                    {ttl?.effectiveRemaining !== null && ttl !== undefined
                      ? `${formatNumber(ttl.effectiveRemaining)} ledgers`
                      : ttl?.archived
                        ? 'archived'
                        : 'unknown'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Bounds</span>
                  <span>
                    <Mono>{formatNumber(policy.threshold)}</Mono> →{' '}
                    <Mono>{formatNumber(policy.extendTo)}</Mono>
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted">Last reported</span>
                  <LastReported ledger={policy.lastReported} />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
