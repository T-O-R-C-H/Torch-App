# Torch

[![CI](https://github.com/T-O-R-C-H/Torch-App/actions/workflows/ci.yml/badge.svg)](https://github.com/T-O-R-C-H/Torch-App/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![network](https://img.shields.io/badge/network-testnet-blueviolet)](https://stellar.expert/explorer/testnet/contract/CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P)
[![dashboard](https://img.shields.io/badge/dashboard-live-brightgreen)](https://torch-app-ashen.vercel.app)

The dashboard, typed SDK and keeper for Torch. A registry that stops Soroban contracts from going dark.

**Testnet · unaudited · no payments.** The registry is deployed only on Stellar testnet. It never holds funds. There is no mainnet switch, no token, and no custody.

| | |
| --- | --- |
| Live dashboard | <https://torch-app-ashen.vercel.app> |
| Registry contract | `CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P` |
| Explorer | <https://stellar.expert/explorer/testnet/contract/CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P> |
| Contract repo | <https://github.com/T-O-R-C-H/Torch-contract> |
| Protocol docs | <https://t-o-r-c-h.github.io/Torch-contract/> |
| App docs | [`docs/`](docs/README.md) |
| Submission brief | [`SUBMISSION.md`](SUBMISSION.md) |
| Demo runbook | [`DEMO.md`](DEMO.md) |

## Project status

- M1 (registry contract) is deployed to testnet and covered by 32 Rust tests in the contract repo.
- M2 (dashboard, typed SDK, keeper) is built, verified against live testnet, and deployed at <https://torch-app-ashen.vercel.app>.
- Open work is tracked as scoped issues in this repo. The project is not yet in the Drips Wave approved list; [`SUBMISSION.md`](SUBMISSION.md) holds the submission material.

Torch stores a declared list of watch policies. A keeper reads that list, checks the real TTLs over Soroban RPC, extends the target contract's instance **and** its Wasm code before either archives, and records what it did. The dashboard makes the policy list legible and gives an owner the controls the contract already exposes.

## Layout

| Path | Package | Responsibility |
| --- | --- | --- |
| `packages/sdk` | `@torch/sdk` | Typed registry client: reads, TTL inspection, transaction building, error decoding |
| `apps/web` | `@torch/web` | Next.js dashboard: overview, register, list, detail, countdowns, owner controls, history |
| `indexer` | `@torch/indexer` | Keeper loop, optional Postgres history, optional webhook alerts, event backfill |

The SDK is source-first (`exports: ./src/index.ts`); Next transpiles it with `transpilePackages: ['@torch/sdk']` and the indexer runs it through `tsx`. There is no separate build artifact to drift.

## Quick start

Requirements: Node.js 24+ (26 LTS recommended; this build was verified on 24.22.2) and pnpm 12.

```bash
pnpm install
cp .env.example .env.local        # for the web app, copy into apps/web/.env.local
pnpm dev                          # http://localhost:3000
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

The web build succeeds without secrets. Server env is validated lazily, so `pnpm build` does not need a live RPC; the data routes are dynamic and fail with an actionable setup message instead of a white page. The web server falls back to the public testnet constants below, so a read-only deployment needs no configuration at all.

## Environment

| Variable | Where | Required | Notes |
| --- | --- | --- | --- |
| `STELLAR_RPC_URL` | web server, indexer | web: no · indexer: yes | Web defaults to `https://soroban-testnet.stellar.org` |
| `STELLAR_NETWORK_PASSPHRASE` | web server, indexer | web: no · indexer: yes | Web defaults to `Test SDF Network ; September 2015` |
| `REGISTRY_CONTRACT_ID` | web server, indexer | web: no · indexer: yes | Web defaults to the live testnet registry; `C...` |
| `NEXT_PUBLIC_REGISTRY_CONTRACT_ID` | web build | no | Only public chain identifier; no secret; defaults to the same registry |
| `KEEPER_SECRET_KEY` | indexer only | yes | `S...`; never public, never in the web bundle |
| `DATABASE_URL` | indexer, web | no | Enables history; SSL used outside localhost |
| `ALERT_WEBHOOK_URL` | indexer | no | Fire-and-forget, 3s timeout |
| `KEEPER_POLL_SECONDS` | indexer | no | Default 30 |
| `INDEXER_START_LEDGER` | indexer backfill | no | Default is the RPC's oldest retained ledger |

The web reads `DATABASE_URL` only in server modules. `scripts/check-client-secrets.mjs` fails CI if `KEEPER_SECRET_KEY`, `ALERT_WEBHOOK_URL`, or `DATABASE_URL` appears in the built client bundle.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Next dev server |
| `pnpm build` | Production web build |
| `pnpm typecheck` | Every package, tests included |
| `pnpm lint` | ESLint across the workspace |
| `pnpm test` | Vitest for SDK, web and indexer |
| `pnpm keeper` | Run the keeper loop |
| `pnpm migrate` | Apply the history schema |
| `pnpm --filter @torch/indexer backfill` | Import `Extended` events as `source = 'event'` |
| `pnpm --filter @torch/indexer smoke` | Manual SDK write smoke test (real testnet writes) |
| `node scripts/browser-check.mjs` | Playwright browser pass at 1440px and 375px, with screenshots (needs a running web server) |

## Data flow

```text
browser ──GET──▶ Next route handler ──▶ @torch/sdk ──▶ Soroban RPC ──▶ registry
browser ──POST /api/tx/prepare──▶ Next (build + simulate) ──▶ unsigned XDR
browser ──Freighter sign──▶ signed XDR
browser ──POST /api/tx/submit──▶ Next ──▶ Soroban RPC ──▶ result
indexer ──▶ @torch/sdk ──▶ RPC; indexer ──▶ Postgres
web ──▶ Postgres (read-only history)
```

Chain state is the source of truth. Postgres stores extension history only: no policy table, no ownership table, no active flag. A policy's state, bounds and owner always come from `get`/`list` on the registry.

API routes:

- `GET /api/registry` — contract, network, latest ledger, next id (`count()`), live policy count, due count, paused count, keeper, admin. Missing initialization returns nulls plus `keeperConfigured: false`, not a 500.
- `GET /api/policies?page=0&limit=50` — zero-indexed page, TTLs joined server-side. `limit` is capped at 50.
- `GET /api/policies?owner=G...` — unpaginated `list_by_owner`, used by the register screen.
- `GET /api/policies/[id]` — policy plus TTL; a `PolicyNotFound` (#4) returns 404 with the never-reused explanation.
- `GET /api/policies/[id]/history` — `{ available, rows }` or `{ available: false, reason }`, never invented rows.
- `POST /api/tx/prepare` — closed union `register | update | pause | resume | remove`, zod-validated, owner-enforced, simulated before returning an unsigned XDR.
- `POST /api/tx/submit` — accepts a signed XDR, checks it invokes this registry, rate-limits, submits and polls.
- `GET /api/health` — 200 when the RPC is reachable, 503 otherwise. No env values are exposed.

## Contract rules the app respects

- `count()` is the next id — policies ever registered, **not** live policies. The overview labels it "Next policy id".
- `list(page, limit)` is zero-indexed; `limit` is clamped into `1..=50`; a page past the end is empty, not an error. Removed ids leave holes.
- Ids start at 0 and are never reused. A stale link shows "removed or never existed"; it never falls through to another policy.
- `update` changes bounds only. Target and owner require remove + register, producing a new id.
- `pause` keeps the policy and its id readable; the keeper skips paused policies. Paused is not protection.
- `report` is keeper-only and records a claim. `last_reported == 0` means never reported; the detail page says "reported by the keeper", not "verified".
- Policy state (active/paused) and target state (healthy/due/archived/unknown) are derived independently. A paused policy with an archived target still shows "Torch cannot restore this".
- Limits: `MIN_THRESHOLD = 100`, `MAX_EXTEND = 3_110_400`, `MAX_POLICIES_PER_OWNER = 20`, `LIST_LIMIT_MAX = 50`.

### `extendTo` is an absolute floor

`ExtendFootprintTTLOp` guarantees each entry in the read-only footprint lives for at least `extendTo` ledgers from the current ledger. It is not an increment. The keeper passes `policy.extend_to` unchanged and pre-checks `remaining >= extend_to` to avoid a pointless transaction. The contract repo's `docs/how-it-works.md` and `change.md` currently describe a `extend_by = extend_to - remaining` delta; that is wrong and under-extends. The app follows CAP-0046-12 and was verified with a real testnet extension.

An extension whose `extendTo` exceeds the network's `maxEntryTtl` is surfaced as a clear error; the policy is never silently lowered.

## TTL inspection

The SDK reads both clocks in batches (200 keys per RPC request, Wasm hashes deduplicated):

1. Instance ledger key from `new Contract(target).getFootprint()`.
2. Instance entry `liveUntilLedgerSeq`.
3. Wasm hash from the instance executable. A Stellar Asset Contract has a built-in executable, handled as "code entry not applicable".
4. Code ledger key from the hash, then its `liveUntilLedgerSeq`.

`remaining = max(0, liveUntil - latestLedger)`. Effective remaining is the shorter of instance and code. A missing instance is "no live instance"; a live instance with missing or archived code is a dead contract (effective 0). A failed TTL read is `unknown`, never zero.

Durations assume ~5 seconds per ledger and are always labelled approximate. Countdowns are not an `aria-live` region.

## Keeper

Configuration is validated at startup. The keeper calls `keeper()` and exits non-zero if the signer does not match; a keeper that spins while unable to report is worse than one that refuses to start.

Each pass:

1. Read `count`, then pages of 50, continuing past empty pages because removed ids create gaps.
2. Skip paused policies. Batch-read instance and code TTLs; select `remaining <= threshold`.
3. Sort by remaining (urgent first), cap at 10 per pass, finish the current item before shutdown.
4. Re-read the TTL immediately before extending; if `remaining >= extend_to`, skip.
5. Refuse archived targets (restore is out of scope), log and alert.
6. Extend instance + code in one `ExtendFootprintTTLOp` with `extendTo = policy.extend_to`; wait for `SUCCESS`; report the closing ledger.
7. Insert a history row only after the extension lands. A failed report is stored with a null report hash and labelled; a failed insert is logged and the extension is never re-sent.
8. Emit one JSON line per pass: `{"scanned":1,"due":0,"extended":0,"failed":0,"msg":"pass complete"}`.

`SIGINT`/`SIGTERM` stop scheduling, let the current item finish, close the database and exit 0.

History migrations are in `indexer/migrations/001_extension_history.sql`; `pnpm migrate` applies them. Backfill records the first ledger it could read in `indexer_state`, and the detail page displays that start. RPC does not retain events indefinitely, so history is never claimed to be complete.

## Deployment

### Web — Vercel

Use the **repository root** as the Vercel project root (or enable "include files outside root") so the pnpm workspace and `@torch/sdk` resolve. Build command: `pnpm --filter @torch/web build`; output: `apps/web/.next`. The public chain values fall back to the built-in testnet constants, so a read-only deploy needs no environment variables; set `STELLAR_RPC_URL`, `STELLAR_NETWORK_PASSPHRASE`, `REGISTRY_CONTRACT_ID`, `NEXT_PUBLIC_REGISTRY_CONTRACT_ID` only to override them, and `DATABASE_URL` to enable history. Never set `KEEPER_SECRET_KEY` on Vercel. No `vercel.json` is needed.

### Indexer — Render

`render.yaml` defines a worker (no HTTP port), a Postgres database, the migration command before start, and secrets for the keeper key and registry. The contract docs already point at `render.yaml`, so this repo provides it. Readiness is verified through logs (`keeper started`, pass JSON lines), not an HTTP port.

## Verification performed

- `pnpm install`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` — all pass.
- Live reads at verification time: `count() = 1`, policy #0, keeper `GBKPH…B54LB`, admin `GB2RB…FMI`, both TTL clocks, latest ledger.
- Real testnet writes with a throwaway funded account (all `SUCCESS`):
  - register: `a2753412a43c879b47d9d509c0ae21b37803384b883d36d8e63cb8dfa9660c27` (ledger 5,967,549, policy #1)
  - update: `c2e129124970799dfa678fc1dfa76a8040a40db26976fcef360190170ace054a`
  - pause: `6fd54d5b46cd12d53a99eb408a3d361e2e6d095f957fb768e6a086b15f86dbee`
  - resume: `f75c2f375e4e2cde9e9ad14d20fe174fe7a1fa5e3472c8304cf81a1aa675045d`
  - remove: `114a5480ce2717b5b880e6d32b7e72ef5e243bf50b59e65bc1143d0ebd48b797`
  - extend (absolute floor, instance + code): `f6be32e5c3ebf3f0e6ea4c54ec4f2e1540c9700ba456c6ba99f29700ed0d8281`
- Read-back after remove returns contract error #4; a fresh id is not reused.
- Keeper startup with a random signer exits 1 with "signer is not the configured keeper".
- Client bundle check: no `KEEPER_SECRET_KEY`, `ALERT_WEBHOOK_URL`, or `DATABASE_URL`.
- Postgres history: migrations applied, `backfill` read real contract events and inserted the two `extended` events for policy #0 (`extended_at` 5,951,776 and 5,951,913). The history API returned them, and the detail page rendered the event rows.
- Playwright against the production build at 1440×1000 and 375×812: overview, policy list, policy detail, removed-id state and register form all render with no page errors or console errors, no horizontal page overflow, and the no-wallet write block works. Screenshots are written to `artifacts/` (ignored).
- Deployed dashboard: <https://torch-app-ashen.vercel.app> returns live data from `/api/registry` (`200`, current testnet ledger and registry counts when checked).

Not verified in this environment: Freighter signatures through the browser extension (no extension or browser keystore was available), the Render keeper worker (defined but not deployed), and webhook delivery. The dashboard deployment is live; history stays unavailable until a keeper writes rows.

A demo recording has not been made. [`DEMO.md`](DEMO.md) is the shot-by-shot runbook.

## Limits and non-goals

Testnet only; no mainnet. No payments, tips, subscriptions, rent credits, tokens, staking or custody. No app accounts, passwords, sessions, email or profiles. No restore of already-archived contracts, no automatic upgrades, no persistent-data-key watching. Freighter is the only wallet, behind an adapter seam. No analytics suite, Prometheus, mobile app or AI anything.

## Maintainers

| Maintainer | Role | Contact |
| --- | --- | --- |
| [@techAlhaji](https://github.com/techAlhaji) | Contract, SDK, dashboard, keeper | ademolabuild@gmail.com |

Community: open an [issue](https://github.com/T-O-R-C-H/Torch-App/issues) or ask in the [Stellar Discord](https://discord.com/invite/zVYdY3ktTn).

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). Issues are scoped for Drips Wave contributors: each has acceptance criteria and a stated tech stack. Security reports follow [`SECURITY.md`](SECURITY.md).

## Contributors

<a href="https://github.com/T-O-R-C-H/Torch-App/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=T-O-R-C-H/Torch-App" alt="Contributors" />
</a>

## License

MIT. See [`LICENSE`](LICENSE).

## Known documentation discrepancies in the contract repo

- `docs/how-it-works.md` and `change.md` describe `ExtendFootprintTTLOp` as a delta and tell the keeper to compute `extend_by = extend_to - remaining`. It is an absolute floor; the app passes `policy.extend_to` directly.
- Event names are documented capitalized (`Extended`, `Registered`), but the deployed contract emits lowercase snake_case topics (`extended`, `registered`, `keeper_set`). Backfill accepts both.
- `docs/index.md` / `README.md` say "No dashboard yet" (stale now that this repo exists).
