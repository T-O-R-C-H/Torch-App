# Drips Wave submission — Torch

Prepared **28 November 2026**. Every link below returns 200 at the time of writing. Torch was **not found in the approved repo list** when checked against [drips.network/wave/stellar](https://www.drips.network/wave/stellar) (about 940 repos); confirm in the Drips UI immediately before submitting, since the list changes.

## One-paragraph project description

Soroban contracts archive when nobody extends their TTL. Extension is permissionless by design (CAP-0046-12), so keeping a contract alive is a public good with no owner: teams assume someone else is watching, or trust a cron job that eventually stops. Soroban RPC cannot enumerate a contract's ledger entries, so a generic watchdog cannot discover what to watch. Torch solves that with an on-chain registry: a contract or its deployer declares a watch policy (target, threshold, `extend_to`), and a keeper reads the public list, checks the real instance and Wasm-code TTLs over RPC, extends both before either archives, and reports the extension. A Next.js dashboard makes the registry legible, lets owners register and control policies through Freighter, and shows extension history. Testnet only, unaudited, no payments or custody.

## Live artifacts

| Artifact | URL |
| --- | --- |
| Live dashboard | <https://torch-app-ashen.vercel.app> |
| App repo (this repo) | <https://github.com/T-O-R-C-H/Torch-App> |
| Contract repo | <https://github.com/T-O-R-C-H/Torch-contract> |
| Protocol docs | <https://t-o-r-c-h.github.io/Torch-contract/> |
| App docs | <https://t-o-r-c-h.github.io/Torch-App/> (workflow in `.github/workflows/docs.yml`; enable Pages → GitHub Actions once) |
| Registry on explorer | <https://stellar.expert/explorer/testnet/contract/CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P> |

On-chain identifiers:

- Registry: `CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P`
- Wasm hash: `a62609d9f3e1ed17556863690ab7812d19fea8b8ef85528c1ad0d1025c8c9c3b`
- Verified extension: `f7606e257bedce6d0d9a2310f482bfd43c172f7c29af351041af823bd9748c43`
- Verified report: `acf8805445fd0ac296cf935eddace59c5dfea17e58c1915161c75e43d4e00a2b`

## How the two repos connect

`Torch-contract` owns the registry: the Rust contract, its spec, tests, deploy script, and protocol docs. It is the source of truth for every function and limit.

`Torch-App` (this repo) contains three layers over that contract:

- `packages/sdk` — a typed client written against the contract's function signatures: reads, TTL inspection for instance and code entries, prepared transactions for owner actions, keeper-side `extendFootprintTtl`, error decoding.
- `apps/web` — the dashboard and server routes. Chain state is read per request; writes are simulated server-side, signed by Freighter client-side, then re-checked and submitted.
- `indexer` — the keeper loop, optional Postgres history, optional webhook alerts, and event backfill.

There is no database of record. Postgres stores extension history and indexer state only; policy state, ownership, and TTLs always come from chain.

## Planned issues

Fourteen scoped issues exist, each with acceptance criteria and a tech stack. Grouped by area:

**Keeper reliability**
- #1 `feat(indexer): alert when the keeper account balance is low` — the keeper pays for extensions; running dry is the failure mode that matters most.
- #5 `feat(indexer): make the per-pass work cap configurable` — today hardcoded at 10.
- #13 `test(indexer): cover archived and unknown TTL keeper paths` — the paths that must never submit.

**Dashboard truthfulness and operations**
- #2 `feat(web): show keeper liveness from the last reported ledger` — "configured" is not "running".
- #4 `feat(web): paginate extension history beyond 50 rows` — the API currently truncates silently.
- #11 `feat(web): export a policy's extension history as CSV`.
- #14 `a11y: audit the dashboard keyboard and screen-reader flow`.

**SDK and confidence**
- #7 `test(sdk): cover TTL batching above 200 ledger keys`.
- #8 `test(web): cover contract error mapping in every API route`.
- #12 `chore(ci): check SDK constants against the deployed contract`.

**Recovery and tooling**
- #6 `feat(scripts): restore archived contracts with RestoreFootprintOp` — separate explicit command, never automatic.
- #9 `ci: add a read-only testnet conformance check`.
- #10 `docs: add a keeper funding and key-rotation runbook`.

**Observability**
- #3 `feat(indexer): expose Prometheus metrics for passes and extensions`.

These are real backlog items, not a list written for the form: the keeper funding gap and history truncation were found while verifying the deployed build.

## Repo relationship (paste-in text)

> `Torch-contract` is the on-chain registry and its authoritative spec. `Torch-App` is the client layer: a typed SDK and keeper that consume the registry, plus the dashboard that exposes it. Contract changes land first; the app pins and checks the contract's limits against them. The app keeps no copy of policy state — Postgres holds extension history only.

## What is not claimed

- **Testnet only, unaudited.** No mainnet deployment. Do not protect production value with it.
- **Hosted keeper and history are not live.** The dashboard is deployed and reads chain state. The Render worker and its Postgres database are defined in `render.yaml` but not deployed, so the live dashboard shows chain-only data and history is unavailable until a keeper writes rows.
- **No demo video yet.** [`DEMO.md`](DEMO.md) is the exact recording runbook. A submission without the recording is incomplete by Wave standards; record it before submitting.
- **Freighter signatures were verified in code paths and with a keypair, not through the browser extension.** No browser keystore was available in the build environment.
- Writes were proven with real testnet transactions (register, update, pause, resume, remove, extend), documented in the README's verification section.

## Pre-submission checklist

- [ ] Confirm Torch is absent from the approved repo list in the Drips UI.
- [ ] Record `DEMO.md` and upload it; add the link here.
- [ ] Enable GitHub Pages for `docs/` and confirm the app docs URL is live.
- [ ] Deploy the Render keeper and confirm one real extension row appears in history.
- [ ] Enable branch protection on `main` (see `.github/branch-protection.md`).
- [ ] Confirm `v0.1.0` release notes list the contract address and both repos.
