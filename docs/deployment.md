# Deployment

## Topology

```text
                    ┌──────────────────────────────┐
  browser ─────────▶│ Next.js on Vercel            │
   (Freighter)      │  reads: RPC                  │
                    │  writes: prepare → sign →    │
                    │          submit → RPC        │
                    └───────┬──────────────┬───────┘
                            │              │
                  Soroban RPC│              │ read-only history
                            ▼              ▼
                    ┌──────────────┐  ┌──────────────┐
                    │ Torch        │  │ Postgres     │
                    │ registry     │  │ (Render)     │
                    └──────▲───────┘  └──────▲───────┘
                           │                 │
                    ┌──────┴─────────────────┴───────┐
                    │ Keeper worker on Render        │
                    │  extends + reports, writes     │
                    │  history                       │
                    └────────────────────────────────┘
```

The chain is the only source of truth for policy state, ownership, and TTLs. Postgres holds extension history and indexer state; the dashboard can run without it.

## Web — Vercel

- **Root directory:** repository root, so the pnpm workspace and `@torch/sdk` resolve.
- **Build command:** `pnpm --filter @torch/web build`
- **Output:** `apps/web/.next` (Next.js is detected automatically).
- **Install command:** default `pnpm install` with the lockfile.

The three public chain values have built-in testnet defaults, so a read-only deploy needs no environment variables. Set them only to override:

| Variable | Default |
| --- | --- |
| `STELLAR_RPC_URL` | `https://soroban-testnet.stellar.org` |
| `STELLAR_NETWORK_PASSPHRASE` | `Test SDF Network ; September 2015` |
| `REGISTRY_CONTRACT_ID` | `CAPAB...RD5P` |
| `NEXT_PUBLIC_REGISTRY_CONTRACT_ID` | same registry id |
| `DATABASE_URL` | unset → history unavailable |

Never set `KEEPER_SECRET_KEY`, `ALERT_WEBHOOK_URL`, or a database superuser URL on Vercel. `scripts/check-client-secrets.mjs` fails CI if a server secret reaches the built client bundle.

There is no `vercel.json`; the defaults above are all that is required.

The current deployment is <https://torch-app-ashen.vercel.app>.

## Keeper — Render

`render.yaml` at the repo root is a blueprint with:

- a **worker** (no HTTP port) running migrations then `pnpm --filter @torch/indexer start`;
- a Postgres 17 database in the same region;
- `KEEPER_SECRET_KEY` and `ALERT_WEBHOOK_URL` as `sync: false` secrets, entered in the dashboard;
- `DATABASE_URL` wired from the database's `connectionString`.

Deploy the blueprint, then set the keeper secret in the Render dashboard. Readiness is verified from logs, not an HTTP port:

```text
keeper started ... registry=CAPAB... keeper=G...
{"scanned":1,"due":0,"extended":0,"failed":0,"msg":"pass complete"}
```

If the process exits with `signer is not the configured keeper`, the secret's public key does not match `keeper()` on the registry. Fix the key or rotate the keeper with `set_keeper`; do not bypass the check.

## Database

Use the internal connection string when the worker and database are co-located; `fromDatabase` does that. External connections require SSL, which the client enables automatically for non-localhost URLs. Apply migrations with `pnpm migrate` (the worker start command already does).

The schema is history only: `extension_history` and `indexer_state`. There is no policy, ownership, or active-flag table, and adding one would be a design regression.

## Production checks

1. `GET /api/health` returns `200` with `rpc: true`; `databaseConfigured` and `database` reflect Postgres.
2. `GET /api/registry` returns the current ledger and counts.
3. The overview page shows a ledger, keeper, and admin, and no setup error.
4. A detail page shows both TTL clocks, or an explicit unknown.
5. The keeper logs a pass with a plausible `scanned` count; `extended` rises when a policy is due.
6. A wallet write is simulated before signing; a rejected transaction never opens Freighter.

## Common failures

| Symptom | Cause | Fix |
| --- | --- | --- |
| "The server is not configured" | Code older than the default-env change, or an invalid override | Redeploy; unset invalid overrides |
| History shows "not configured" | `DATABASE_URL` missing on the web deployment | Set it, or accept chain-only reads |
| History empty but keeper runs | Migrations not applied, or backfill never run | `pnpm migrate`; run backfill |
| Keeper exits at startup | Signer mismatch or malformed key | Match `keeper()` or rotate with `set_keeper` |
| Dashboard unreachable | Vercel build failed | Check the build log; the workspace root must be the repo root |

## Verification status

The web app is deployed and responding with live testnet reads. The Render keeper worker and its Postgres database are defined in `render.yaml` but **not deployed**; there is no hosted keeper or hosted history yet. Do not describe history as live until a worker is running and writing rows.
