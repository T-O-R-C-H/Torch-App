'use client'

import type { HistoryResponse } from '@/lib/api'
import { formatNumber } from '@torch/sdk'
import { Card, CardHeader, Chip, HashLink, Mono } from './ui'

export function HistoryTable({
  history,
  lastReported,
}: {
  history: HistoryResponse | undefined
  lastReported: number
}) {
  return (
    <Card>
      <CardHeader
        title="Extension history"
        subtitle="From the indexer's Postgres cache. Chain state stays the source of truth."
      />
      {!history ? (
        <p className="px-4 py-4 text-sm text-muted">Reading history…</p>
      ) : !history.available ? (
        <div className="px-4 py-4 text-sm">
          <p className="text-text">History unavailable.</p>
          <p className="mt-1 text-muted">{history.reason}</p>
          <p className="mt-2 text-xs text-muted">
            The chain still says:{' '}
            {lastReported === 0
              ? 'never reported by the keeper.'
              : `reported by the keeper at ledger ${formatNumber(lastReported)}.`}
          </p>
        </div>
      ) : history.rows.length === 0 ? (
        <div className="px-4 py-4 text-sm text-muted">
          <p>No extension rows for this policy yet.</p>
          <p className="mt-1 text-xs">
            History begins at ledger{' '}
            {history.historyStartsAt === null ? 'unknown' : formatNumber(history.historyStartsAt)};
            Soroban RPC does not
            retain events indefinitely, so this is not a complete history.
          </p>
        </div>
      ) : (
        <div>
          <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-muted">
                <th scope="col" className="px-4 py-2 font-medium">Extended at</th>
                <th scope="col" className="px-4 py-2 font-medium">Remaining before → after</th>
                <th scope="col" className="px-4 py-2 font-medium">Extension tx</th>
                <th scope="col" className="px-4 py-2 font-medium">Report tx</th>
                <th scope="col" className="px-4 py-2 font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {history.rows.map((row, index) => (
                <tr key={`${row.extendedAtLedger}-${index}`} className="align-top">
                  <td className="px-4 py-2">
                    <Mono>{formatNumber(row.extendedAtLedger)}</Mono>
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {row.remainingBefore === null ? 'unknown' : formatNumber(row.remainingBefore)} →{' '}
                    {row.remainingAfter === null ? 'unknown' : formatNumber(row.remainingAfter)}
                  </td>
                  <td className="px-4 py-2">
                    {row.extensionTxHash ? (
                      <HashLink hash={row.extensionTxHash} />
                    ) : (
                      <span className="text-muted">none</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {row.reportTxHash ? (
                      <>
                        <HashLink hash={row.reportTxHash} />
                        {row.reportLedger ? (
                          <div className="text-[11px] text-muted">
                            reported at {formatNumber(row.reportLedger)}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-xs text-warn">report failed · extension landed</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <Chip tone={row.source === 'keeper' ? 'ok' : 'neutral'}>{row.source}</Chip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          <ul className="divide-y divide-line md:hidden">
            {history.rows.map((row, index) => (
              <li key={`${row.extendedAtLedger}-${index}`} className="space-y-1.5 p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">Extended at</span>
                  <Mono>{formatNumber(row.extendedAtLedger)}</Mono>
                </div>
                <div className="flex justify-between gap-2 text-xs">
                  <span className="text-muted">Remaining before → after</span>
                  <span>
                    {row.remainingBefore === null ? 'unknown' : formatNumber(row.remainingBefore)} →{' '}
                    {row.remainingAfter === null ? 'unknown' : formatNumber(row.remainingAfter)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-muted">Extension tx</span>
                  {row.extensionTxHash ? (
                    <HashLink hash={row.extensionTxHash} />
                  ) : (
                    <span className="text-muted">none</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-muted">Report tx</span>
                  {row.reportTxHash ? (
                    <span className="text-right">
                      <HashLink hash={row.reportTxHash} />
                      {row.reportLedger ? (
                        <span className="block text-[11px] text-muted">
                          reported at {formatNumber(row.reportLedger)}
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="text-warn">report failed · extension landed</span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Source</span>
                  <Chip tone={row.source === 'keeper' ? 'ok' : 'neutral'}>{row.source}</Chip>
                </div>
              </li>
            ))}
          </ul>

          <p className="px-4 py-3 text-xs text-muted">
            History begins at ledger{' '}
            {history.historyStartsAt === null ? 'unknown' : formatNumber(history.historyStartsAt)}. The
            extension tx and the report tx are different transactions; a report is a signed log, not
            proof.
          </p>
        </div>
      )}
    </Card>
  )
}
