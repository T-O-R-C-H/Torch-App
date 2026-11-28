# Torch

**A registry that stops Soroban contracts from going dark.**

Soroban ledger entries expire. When a contract's instance or Wasm code entry archives, the contract stops answering. Extension is permissionless ([CAP-0046-12](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0046-12.md)), so keeping a contract alive is a public good with no owner: teams assume someone else is watching, or trust a cron job that eventually stops.

Torch makes the responsibility explicit and public. A contract or its deployer registers a watch policy on-chain — which contract, how close to archival to act, how far to extend — and a keeper reads that list, checks the real TTLs over Soroban RPC, and extends the instance and code entries before either archives. The dashboard shows the list, both clocks, and the extension history.

The registry is a contract rather than a config file because Soroban RPC can fetch a specific ledger key but cannot enumerate a contract's entries. Without a declared list, no generic keeper can discover what to watch.

## What is live

| | |
| --- | --- |
| Network | Stellar **testnet** only; unaudited, no mainnet deployment |
| Registry | `CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P` |
| Dashboard | <https://torch-app-ashen.vercel.app> |
| Explorer | [stellar.expert](https://stellar.expert/explorer/testnet/contract/CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P) |
| Contract repo | <https://github.com/T-O-R-C-H/Torch-contract> |
| App repo | <https://github.com/T-O-R-C-H/Torch-App> |

## Read this next

- [Protocol mechanics](protocol.md) — the policy lifecycle, TTL semantics, and what the keeper does each pass.
- [Contract reference](contract-reference.md) — every public function, error, and constant.
- [Dashboard guide](dashboard.md) — register, inspect, and control a policy.
- [Keeper operations](keeper.md) — run, monitor, and recover the keeper.
- [Developer guide](developer.md) — setup, SDK, and API.
- [Deployment](deployment.md) — how the web app, keeper, and database fit together.
- [Ecosystem and positioning](ecosystem.md) — the honest review behind the project.
- [Contributing](https://github.com/T-O-R-C-H/Torch-App/blob/main/CONTRIBUTING.md).

## What Torch does not do

No payments, tokens, staking, custody, or app accounts. No mainnet switch. No restore of already-archived contracts. No automatic contract upgrades. No watching of individual persistent data keys (v1 watches the instance and code entries, which are the entries that make a contract callable).

**Last reported** means the keeper reported an extension. It is a signed operational claim, not on-chain proof: a contract cannot read another contract's TTL.
