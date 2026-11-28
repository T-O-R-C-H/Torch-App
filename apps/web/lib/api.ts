import type { ContractTtl, Policy } from '@torch/sdk'

export type RegistryResponse = {
  contractId: string
  network: string
  latestLedger: number
  count: number
  keeper: string | null
  admin: string | null
  keeperConfigured: boolean
  livePolicyCount: number
  dueCount: number
  pausedCount: number
}

export type PoliciesResponse = {
  policies: Policy[]
  ttls: ContractTtl[]
  count: number
  page: number
  limit: number
  fetchedAt: string
}

export type PolicyResponse = {
  policy: Policy
  ttl: ContractTtl
  historyAvailable: boolean
  fetchedAt: string
}

export type HistoryRow = {
  policyId: number
  target: string
  extendedAtLedger: number
  extensionTxHash: string | null
  remainingBefore: number | null
  remainingAfter: number | null
  reportTxHash: string | null
  reportLedger: number | null
  source: 'keeper' | 'event'
  createdAt: string
}

export type HistoryResponse =
  | { available: true; rows: HistoryRow[]; historyStartsAt: number | null }
  | { available: false; reason: string }

export type PrepareAction =
  | { action: 'register'; address: string; target: string; threshold: number; extendTo: number }
  | { action: 'update'; address: string; policyId: number; threshold: number; extendTo: number }
  | { action: 'pause'; address: string; policyId: number }
  | { action: 'resume'; address: string; policyId: number }
  | { action: 'remove'; address: string; policyId: number }

export type PrepareResponse = {
  xdr: string
  fee: string
  summary: string
  networkPassphrase: string
}

export class ApiError extends Error {
  readonly status: number
  readonly details: string | null
  readonly neverReused: boolean

  constructor(message: string, status: number, details: string | null, neverReused = false) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
    this.neverReused = neverReused
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  })
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null
  if (!response.ok) {
    throw new ApiError(
      typeof body?.message === 'string' ? body.message : `Request failed (${response.status}).`,
      response.status,
      typeof body?.details === 'string' ? body.details : null,
      body?.neverReused === true,
    )
  }
  return body as T
}

export const api = {
  registry: () => request<RegistryResponse>('/api/registry'),
  policies: (page: number) => request<PoliciesResponse>(`/api/policies?page=${page}&limit=50`),
  ownerPolicies: (owner: string) =>
    request<PoliciesResponse>(`/api/policies?owner=${encodeURIComponent(owner)}`),
  policy: (id: number) => request<PolicyResponse>(`/api/policies/${id}`),
  history: (id: number) => request<HistoryResponse>(`/api/policies/${id}/history`),
  prepare: (body: PrepareAction) =>
    request<PrepareResponse>('/api/tx/prepare', { method: 'POST', body: JSON.stringify(body) }),
  submit: (xdr: string) =>
    request<{ hash: string; status: 'SUCCESS' | 'FAILED' | 'PENDING'; ledger?: number }>(
      '/api/tx/submit',
      { method: 'POST', body: JSON.stringify({ xdr }) },
    ),
}
