# Developer guide

## Repository layout

```text
packages/sdk   @torch/sdk      typed registry client, TTL inspection, tx building
apps/web       @torch/web      Next.js dashboard and route handlers
indexer        @torch/indexer  keeper loop, history, backfill, alerts
```

The SDK is source-first (`exports: ./src/index.ts`). Next transpiles it; the indexer runs it with `tsx`. There is no separate build artifact to drift.

## Local setup

```bash
pnpm install
cp .env.example apps/web/.env.local   # optional; the web defaults to public testnet config
pnpm dev
```

`pnpm dev` serves <http://localhost:3000>. The keeper is separate: `pnpm keeper`.

Checks:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
node scripts/check-client-secrets.mjs   # after a build
```

Tests: 19 SDK, 9 indexer, 10 web.

## SDK

```ts
import {
  serverFor,
  readCount,
  readPolicies,
  readContractTtl,
  buildRegister,
  submitSigned,
  type Network,
} from '@torch/sdk'

const network: Network = {
  rpcUrl: 'https://soroban-testnet.stellar.org',
  networkPassphrase: 'Test SDF Network ; September 2015',
  contractId: 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P',
}

const server = serverFor(network)

const count = await readCount(server, network)        // next id, not live count
const page = await readPolicies(server, network, 0)   // zero-indexed, max 50
const ttl = await readContractTtl(server, page[0].target)

console.log(ttl.instance?.remaining, ttl.code?.remaining, ttl.archived)
```

Reads simulate a transaction from a throwaway source account. They need no funded key and cost nothing. Transient RPC failures retry with backoff; submitted writes never retry.

### Build a write, sign it elsewhere

```ts
const prepared = await buildRegister({
  server,
  network,
  owner: publicKey,
  target: 'C...',
  threshold: 1000,
  extendTo: 2_000_000,
})

// prepared.xdr is unsigned. The wallet signs it client-side.
const signed = await freighter.signTransaction(prepared.xdr, {
  networkPassphrase: network.networkPassphrase,
  address: publicKey,
})

const result = await submitSigned({ server, network, networkPassphrase: network.networkPassphrase, xdr: signed })
```

`submitSigned` checks that the envelope is a single invoke against the configured registry, rejects fee-bump envelopes, submits, and polls until `SUCCESS`, `FAILED`, or a 30s pending timeout. A pending result is not success.

### Extend as the keeper

```ts
import { Keypair } from '@stellar/stellar-sdk'
import { extendContractTtl } from '@torch/sdk'

const result = await extendContractTtl({
  server,
  networkPassphrase: network.networkPassphrase,
  signer: Keypair.fromSecret(secret),
  target,
  extendTo: policy.extendTo,   // absolute floor, not a delta
})
```

`{ status: 'already' }` means the remaining TTL was already at or above `extendTo`; nothing was submitted. `{ status: 'extended' }` carries the hash and closing ledger.

### TTL data shapes

`readContractTtl` returns `instance`, `code`, `wasmHash`, `effectiveRemaining`, and `archived`. Each clock is `{ liveUntilLedger, remaining, archived }` or `null` when the entry does not exist. `effectiveRemaining` is the shorter clock (or 0 when code is missing). Failed reads throw; the caller decides how to display "unknown".

## API

All routes are dynamic and read chain state per request. Errors use `{ error, message, details }`.

| Route | Behaviour |
| --- | --- |
| `GET /api/registry` | Contract, network, latest ledger, `count()`, live/due/paused counts, keeper, admin |
| `GET /api/policies?page=0&limit=50` | Zero-indexed page with TTLs; limit capped at 50 |
| `GET /api/policies?owner=G...` | `list_by_owner`, unpaginated |
| `GET /api/policies/[id]` | Policy plus TTL; missing id returns 404 with `neverReused: true` |
| `GET /api/policies/[id]/history` | `{ available, rows }` or `{ available: false, reason }` |
| `POST /api/tx/prepare` | Closed union `register \| update \| pause \| resume \| remove`, simulated before signing |
| `POST /api/tx/submit` | Signed XDR, registry checked, rate-limited, polled |
| `GET /api/health` | 200 when RPC is reachable, else 503; no env values exposed |

History response shape, with the real backfilled row for policy 0:

```json
{
  "available": true,
  "rows": [
    {
      "policyId": 0,
      "target": "C...",
      "extendedAtLedger": 5951776,
      "extensionTxHash": null,
      "remainingBefore": null,
      "remainingAfter": null,
      "reportTxHash": "acf8805445fd0ac296cf935eddace59c5dfea17e58c1915161c75e43d4e00a2b",
      "reportLedger": 5951776,
      "source": "event",
      "createdAt": "<ISO-8601>"
    }
  ],
  "historyStartsAt": 5951776
}
```

Event rows have no extension transaction hash; keeper rows do. A failed report stores `reportTxHash: null` and is labelled, not rendered as verified.

## Conventions

- TypeScript strict; no `any` in exported surfaces.
- Server-only modules import `server-only`; never import `lib/env.ts` from a client component.
- Errors are decoded through `toTorchError` so contract codes and messages stay consistent.
- No floats for ledger math. Ledger values are integers.
- No secret in the client bundle. CI enforces this against the built output.
- UI: loading, empty, unknown, and error are distinct states. Unknown TTL is never displayed as 0.
