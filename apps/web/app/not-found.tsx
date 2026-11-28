import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">
        This URL does not match a dashboard route. If you were looking for a policy, use its id on the
        policies page; removed ids show their own retired state.
      </p>
      <Link href="/policies" className="mt-4 inline-block text-sm text-ember hover:underline">
        Back to policies
      </Link>
    </div>
  )
}
