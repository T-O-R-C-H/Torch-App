# Protocol mechanics

## Why entries expire

Every Soroban ledger entry has a time-to-live measured in ledgers. Testnet closes a ledger roughly every 5 seconds. When the TTL reaches zero the entry is archived: reads fail until someone pays to restore it. For a contract, two entries matter:

1. **The instance entry** — the contract's own state and metadata.
2. **The Wasm code entry** — the executable, shared by every contract deployed from the same Wasm hash.

The shorter clock decides when the contract dies. A live instance whose code entry archived is still unusable.

## The policy

A policy is a public declaration:

```rust
pub struct WatchPolicy {
    pub id: u32,
    pub owner: Address,
    pub target: Address,
    pub threshold: u32,     // act when remaining TTL <= threshold
    pub extend_to: u32,     // extend so remaining TTL >= extend_to
    pub active: bool,
    pub registered_at: u32,
    pub last_reported: u32,
}
```

Only the policy owner can change or remove it. The registry admin cannot touch a policy, and neither can the target contract. Anyone can read the list without authorization.

## Lifecycle

```text
register ──▶ Active ──▶ (pause ⇄ resume) ──▶ remove
                 │
                 └─▶ keeper extends instance + code, then report()s
```

- `register` returns a new id. Ids are monotonic and **never reused**; `count()` is the number ever registered, not the number live. Removed policies leave holes.
- `pause` keeps the policy readable and the id reserved. The keeper skips it. Paused is not protection: if the target is already due, pausing does not extend anything.
- `remove` deletes the policy permanently. The target is not extended or restored.
- `update` changes only `threshold` and `extend_to`. Changing the target or owner means remove and register, which produces a new id.

## `extend_to` is an absolute floor

This is the detail most implementations get wrong. `ExtendFootprintTTLOp` guarantees each entry in the read-only footprint lives for **at least** `extend_to` ledgers **from the current ledger**. It is not an increment, and it does not add to the current remaining TTL.

The keeper passes `policy.extend_to` unchanged. It skips the transaction when `remaining >= extend_to`, because the operation would be a no-op. Computing `extend_by = extend_to - remaining` and passing that is wrong and under-extends.

If `extend_to` exceeds the network's current `maxEntryTtl`, the transaction is refused. Torch surfaces that error and leaves the policy unchanged; it never silently lowers the value.

## What one keeper pass does

1. Read `count()`, then pages of `list()` (limit 50), continuing past empty pages because removed ids create gaps.
2. Skip paused policies.
3. Batch-read the instance and code TTLs (200 ledger keys per RPC request, Wasm hashes deduplicated).
4. Select policies whose effective remaining TTL is at or below their threshold, most urgent first, capped at 10 per pass.
5. Re-read the TTL immediately before extending. If `remaining >= extend_to`, skip.
6. Refuse archived targets; restore is out of scope. Log and alert.
7. Submit one `ExtendFootprintTTLOp` covering the instance **and** the code entry, with `extendTo = policy.extend_to`. Wait for `SUCCESS`.
8. Call `report(id, closing_ledger)` as the keeper. A failed report is recorded with a null hash and labelled, never silently dropped.
9. Insert the history row only after the extension lands. A failed insert is logged; the extension is never re-sent.

One JSON line per pass:

```json
{"scanned":1,"due":0,"extended":0,"failed":0,"msg":"pass complete"}
```

## TTL reading and honesty rules

- The SDK reads the instance entry, extracts the Wasm hash, then reads the code entry. Stellar Asset Contracts have a built-in executable and no code entry to watch.
- `remaining = max(0, liveUntil - latestLedger)`.
- A failed read is `unknown`, never zero. The UI shows "unknown" and does not schedule work from it.
- A missing instance is "no live instance". A live instance with missing or archived code is "dead contract" with effective remaining 0.
- Durations assume ~5 seconds per ledger and are labelled approximate. Countdowns are not live regions.

## Why reports are not proof

The registry can authorize the keeper's `report`, but it cannot verify that an extension happened: a Soroban contract cannot read another contract's TTL. So `last_reported` is a signed claim with a ledger number. The dashboard says "reported by the keeper", not "verified". This is also why v1 has no payment layer — paying against an unverifiable claim would be trust-based.

## Failure modes

| Failure | Behaviour |
| --- | --- |
| RPC unavailable | Reads retry transient errors; the UI shows unknown, not zero |
| Keeper signer mismatch | Keeper exits non-zero at startup instead of spinning |
| Target archived | Refused and alerted; no restore |
| `extend_to` above `maxEntryTtl` | Transaction refused with a clear error; policy unchanged |
| Report fails after extension | Extension recorded with a null report hash and labelled |
| History insert fails | Logged; extension is not retried |
| Database unset | Keeper still extends; no history is stored |
