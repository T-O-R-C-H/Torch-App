/** Decode an `Extended` event. The deployed contract emits lowercase topics. */
export function decodeEvent(
  topics: unknown[],
  data: unknown,
): { id: number; target: string; extendedAt: number | null } | null {
  const name = typeof topics[0] === 'string' ? topics[0].toLowerCase() : ''
  if (name !== 'extended') return null

  const rawId = topics[1]
  const id =
    typeof rawId === 'number'
      ? rawId
      : typeof rawId === 'bigint'
        ? Number(rawId)
        : typeof rawId === 'string' && /^\d+$/.test(rawId)
          ? Number(rawId)
          : null
  if (id === null || !Number.isInteger(id)) return null

  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const target = typeof record.target === 'string' ? record.target : 'unknown'
  const extendedAt =
    typeof record.extended_at === 'number' && Number.isInteger(record.extended_at)
      ? record.extended_at
      : typeof record.extended_at === 'bigint'
        ? Number(record.extended_at)
        : null
  return { id, target, extendedAt }
}
