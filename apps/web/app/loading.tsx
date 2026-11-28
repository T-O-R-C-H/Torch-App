export default function Loading() {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-muted" role="status">
      <span className="size-3 animate-spin rounded-full border border-muted border-t-transparent" />
      Reading chain state…
    </div>
  )
}
