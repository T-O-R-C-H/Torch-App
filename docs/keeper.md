# Keeper operations

The keeper is a long-running Node process in `indexer/`. It reads the on-chain registry, extends contracts that are close to archival, and records what it did. It needs no privilege to extend — extension is permissionless — but it does need to match the registry's configured keeper to call `report`.

## What it needs

| Variable | Required | Notes |
| --- | --- | --- |
| `STELLAR_RPC_URL` | yes | `https://soroban-testnet.stellar.org` |
| `STELLAR_NETWORK_PASSPHRASE` | yes | `Test SDF Network ; September 2015` |
| `REGISTRY_CONTRACT_ID` | yes | The registry to serve |
| `KEEPER_SECRET_KEY` | yes | `S...` funded testnet key; must equal `keeper()` |
| `DATABASE_URL` | no | Enables extension history; omitted is supported |
| `ALERT_WEBHOOK_URL` | no | Fire-and-forget JSON POST, 3s timeout |
| `KEEPER_POLL_SECONDS` | no | Default 30 |
| `INDEXER_START_LEDGER` | no | Backfill lower bound; default is RPC's oldest retained ledger |

Config is validated at startup. A random or mismatched signer exits non-zero with `signer is not the configured keeper` rather than running blind. The secret key is read only by the keeper; it must never appear in the web app or a `NEXT_PUBLIC_*` variable.

## Run it

```bash
pnpm install
pnpm migrate                              # with DATABASE_URL set
pnpm keeper
```

Or run the keeper through the workspace filter:

```bash
pnpm --filter @torch/indexer start
```

`SIGINT`/`SIGTERM` stop scheduling, let the current item finish, close the database, and exit 0.

## Logs

One JSON line per pass:

```json
{"scanned":1,"due":0,"extended":0,"failed":0,"msg":"pass complete"}
```

Read it as: policies scanned, policies due, extensions that landed, failures. A pass with `scanned: 0` and a healthy RPC usually means the registry is empty, not that the keeper is broken. Startup logs the keeper address, registry id, latest ledger, and whether history is enabled.

## History and backfill

`indexer/migrations/001_extension_history.sql` creates the history tables. The keeper records a row only after an extension transaction succeeds. Reports are attached to that row; a failed report leaves a null hash and a label.

Backfill imports `Extended` events from RPC:

```bash
pnpm --filter @torch/indexer backfill
```

The deployed contract emits lowercase topics (`extended`), while the docs use capitalized Rust names. The decoder accepts both. Backfill stores the first ledger it could read; the dashboard displays that as the history start so nobody reads a partial window as complete.

## Alerts

`ALERT_WEBHOOK_URL` receives fire-and-forget JSON for extension failures, report failures, archived targets, and a keeper whose rent balance is running low. Delivery is not retried and does not block the pass.

## Operational checklist

1. Confirm the keeper address on the overview matches the process's public key.
2. Confirm `due` is being acted on: `extended` should rise when policies cross their threshold.
3. Watch for repeated `failed` counts — the usual causes are an archived target, `extend_to` above `maxEntryTtl`, or an unfunded keeper account.
4. Keep the keeper account funded. Extension fees are paid by the keeper, and a keeper that cannot pay stops being useful without necessarily crashing.
5. Check `/api/health` on the dashboard deployment for RPC and database reachability, not for keeper liveness.
6. Rotate the keeper key with `set_keeper` from the admin, then restart the process. Rotation is a contract call, not an app setting.

## What it deliberately does not do

- Restore archived contracts (`RestoreFootprintOp`). Archival is reported, not repaired.
- Retry an extension that was submitted and failed. Re-sending could double-pay.
- Watch individual persistent data keys. v1 watches the instance and code entries; keys cannot be enumerated.
- Change a policy's bounds. If `extend_to` is above the network maximum, the keeper reports the error and leaves the policy alone.
