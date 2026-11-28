# Dashboard guide

Live: <https://torch-app-ashen.vercel.app> (Stellar testnet only).

The dashboard is a read-and-control surface over the registry. It does not hold keys, accounts, or funds. Wallet signatures happen in Freighter on your machine.

## Overview

- **Next policy id** is `count()`: policies ever registered. It is not the live count. Removed ids leave holes and are never reused.
- **Live policies** is the number returned by scanning `list()`.
- **Due (active)** counts active policies whose shorter TTL clock is at or below their threshold. This is what the keeper will act on.
- **Paused** counts policies the keeper skips. It does not mean protected.
- **Keeper configured** means `keeper()` returned an address. It does not prove the keeper process is running.

Reads come from Soroban RPC on every request; the page states the ledger it read. A failed read shows an error or `unknown`, never zero.

## Connect a wallet

1. Install [Freighter](https://www.freighter.app/) and switch it to **Testnet**.
2. Click **Connect wallet**. Torch requests the public key only.
3. If Freighter is on another network, reads still work and writes are blocked with an explicit message.

Freighter is the only supported wallet.

## Register a contract

You need the target's contract id (`C...`), a threshold, and an `extend_to`.

- **Threshold** — act when remaining TTL is at or below this many ledgers. Minimum 100.
- **`extend_to`** — the floor to extend to, measured from the current ledger. It must be greater than the threshold and at most 3,110,400. It is not an increment.

Workflow:

1. Enter the target, threshold, and `extend_to`.
2. The server simulates the transaction. A simulation failure stops here; your wallet is never opened for a transaction that would fail.
3. Freighter shows the prepared XDR for signature.
4. The signed XDR goes to `/api/tx/submit`, which re-checks that it invokes this registry, submits it, and polls until a terminal status.
5. The new policy id appears. Ids are never reused.

You can register up to 20 policies per owner address. Targets are not deduplicated.

## Manage a policy

Open a policy by id. The detail page shows owner, target, both TTL clocks (instance and code), the effective clock, the keeper's last report, and extension history.

Owner controls, each signed in Freighter:

| Action | Effect |
| --- | --- |
| Update bounds | Changes threshold and `extend_to` only |
| Pause | Keeper skips it; id and policy stay readable |
| Resume | Keeper includes it again |
| Remove | Deletes the policy permanently; the id is never reused |

Changing the target or owner requires remove + register, which creates a new id.

## Read the clocks correctly

- **Instance** and **code** are separate entries with separate TTLs. The shorter one decides when the contract stops working.
- A live instance with archived or missing code is shown as dead, even if the instance clock looks healthy.
- **Unknown** means the read failed. It is not zero and no action is scheduled from it.
- Durations assume ~5 seconds per ledger and are approximate. Values are as of the ledger shown; refetching is what updates them.

## History

When a database is configured, each policy shows extensions the keeper recorded: extended-at ledger, when it was reported, and the report transaction. Rows come from Postgres and only from observed keeper activity. If history is unavailable, the page says so; it never invents rows.

Backfill imports `Extended` events from RPC. RPC does not retain events forever, so history is never claimed to be complete. The page shows the first ledger backfill could read.

## Removed or unknown ids

A link to a removed id shows "removed or never existed". It never falls through to another policy. This is deliberate: ids are never reused, so a stale link cannot show someone else's contract.
