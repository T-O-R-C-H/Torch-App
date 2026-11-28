'use client'

import { useEffect } from 'react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // Keep the raw error in the console for details; never invent a success state.
    console.error(error)
  }, [error])

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-lg font-semibold text-bad">This page could not be rendered</h1>
      <p className="mt-2 text-sm text-muted">
        No chain data is shown because the read failed. The error is not a zero TTL.
      </p>
      <pre className="mt-4 overflow-x-auto rounded border border-line bg-surface p-3 font-mono text-[11px] text-muted">
        {error.message}
      </pre>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded border border-line px-3 py-1.5 text-sm hover:border-ember hover:text-ember"
      >
        Try again
      </button>
    </div>
  )
}
