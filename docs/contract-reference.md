# Contract reference

The registry is one contract with one responsibility: hold the list of contracts that should stay alive. Source: [`Torch-contract`](https://github.com/T-O-R-C-H/Torch-contract). The authoritative Rust spec lives in that repo's `SPEC.md`; if the two disagree, the spec is right and this page gets fixed.

- Testnet contract: `CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P`
- Wasm hash: `a62609d9f3e1ed17556863690ab7812d19fea8b8ef85528c1ad0d1025c8c9c3b`
- 15 exported functions, 32 Rust tests.

## Storage

| Key | Space | Type |
| --- | --- | --- |
| `Admin` | instance | `Address` |
| `Keeper` | instance | `Address` |
| `Count` | instance | `u32` |
| `Policy(u32)` | persistent | `WatchPolicy` |
| `OwnerIndex(Address)` | persistent | `Vec<u32>` |

Instance storage shares one TTL with the contract instance and its code, so one extension keeps the registry itself alive. Every persistent write extends that entry with `SELF_THRESHOLD = 518_400` and `SELF_EXTEND_TO = 3_110_400`.

## Types

```rust
pub struct WatchPolicy {
    pub id: u32,
    pub owner: Address,
    pub target: Address,
    pub threshold: u32,
    pub extend_to: u32,
    pub active: bool,
    pub registered_at: u32,
    pub last_reported: u32,
}

pub enum Error {
    AlreadyInitialized = 1, NotInitialized = 2, Unauthorized = 3,
    PolicyNotFound = 4, ThresholdOutOfRange = 5, TargetOutOfRange = 6,
    ExtendTooLarge = 7, LimitOutOfRange = 8, TooManyPolicies = 9,
    ReportInFuture = 10,
}
```

`Unauthorized`, `TargetOutOfRange` and `LimitOutOfRange` are reserved: host auth errors surface as host errors, and `list` clamps rather than rejects. The numbers are kept so they never shift.

## Functions

| Function | Parameters | Returns | Auth |
| --- | --- | --- | --- |
| `init` | `admin: Address` | `Result<(), Error>` | `admin` |
| `admin` | — | `Result<Address, Error>` | — |
| `keeper` | — | `Result<Address, Error>` | — |
| `set_keeper` | `keeper: Address` | `Result<(), Error>` | admin |
| `transfer_admin` | `new_admin: Address` | `Result<(), Error>` | admin |
| `count` | — | `u32` | — |
| `register` | `owner, target, threshold, extend_to` | `Result<u32, Error>` | `owner` |
| `get` | `id: u32` | `Result<WatchPolicy, Error>` | — |
| `list` | `page, limit` | `Vec<WatchPolicy>` | — |
| `list_by_owner` | `owner: Address` | `Vec<WatchPolicy>` | — |
| `update` | `id, threshold, extend_to` | `Result<(), Error>` | policy owner |
| `pause` / `resume` / `remove` | `id: u32` | `Result<(), Error>` | policy owner |
| `report` | `id, extended_at` | `Result<(), Error>` | keeper |

`admin()` and `keeper()` return `NotInitialized` before initialization; there is no zero address in Soroban.

## Rules

- `register` rejects `threshold < 100`, `extend_to <= threshold` (`ThresholdOutOfRange`), and `extend_to > 3_110_400` (`ExtendTooLarge`). The 21st policy for one owner returns `TooManyPolicies`.
- Targets are not deduplicated. Two owners may watch the same contract; a contract may watch itself.
- `update`, `pause`, `resume`, and `remove` authorize the **policy owner**, never the admin and never the target.
- `report` authorizes the configured keeper and rejects `extended_at` greater than the current ledger (`ReportInFuture`).
- `list` clamps `limit` into `1..=50`, returns an empty vector past the end, and skips ids removed after the counter advanced.
- Read functions never panic on a missing policy; `get` returns `PolicyNotFound` (4).
- Every mutating function extends the instance TTL; every persistent write extends that entry.

Constants: `MIN_THRESHOLD = 100`, `MAX_EXTEND = 3_110_400` (~180 days at 5s ledgers; confirm the live `maxEntryTtl`), `MAX_POLICIES_PER_OWNER = 20`, `LIST_LIMIT_MAX = 50`.

## Events

`#[contractevent]` structs: `Initialized` (admin topic), `KeeperSet` (keeper topic), `AdminChanged`, `Registered` (id topic, plus owner, target, bounds), `Updated` (id), `Paused` / `Resumed` (id), `Removed` (id, owner), `Extended` (id, `extended_at`).

**Deployed topics are lowercase snake_case** (`extended`, `registered`, `keeper_set`), not the capitalized Rust type names. Indexers must match the deployed form; the keeper's backfill accepts both.

## Function to user flow

| Function | Step it serves |
| --- | --- |
| `init`, `admin`, `transfer_admin`, `set_keeper` | Deploy and ops handover |
| `register` | A deployer adds a contract in the dashboard |
| `list`, `count` | Keeper pulls its work queue |
| `get` | Dashboard countdown for one policy |
| `list_by_owner` | Dashboard "my contracts" |
| `update` | Owner changes how early the keeper acts |
| `pause`, `resume`, `remove` | Pre-launch, holidays, abandonment |
| `report` | Keeper records an extension publicly |
