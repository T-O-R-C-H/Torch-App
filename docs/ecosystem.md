# Ecosystem and positioning

This is the review that shaped the project, kept current as of **November 2026**. Claims link to their source; anything unverified is marked.

## The landscape

**The stack.** Stellar's smart-contract layer is Soroban. Two protocol facts drive Torch:

- Archival is real. Ledger entries expire and must be extended or restored. The Stellar docs describe extending a deployed contract's TTL and distinguish the instance from the code entry ([developer docs](https://developers.stellar.org/docs/build/guides/conventions/extending-wasm-ttl)).
- Extension is permissionless by design, stated in [CAP-0046-12](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0046-12.md). Any account may extend any entry. That makes keeping a contract alive a public good with no natural owner.

Soroban RPC can fetch a specific ledger key but cannot enumerate a contract's entries. This is why a generic watchdog cannot discover what to watch without a declared list — the reason Torch is a contract and not a config file.

**Drips Wave.** The Stellar Wave program listed roughly **940 approved repos** and more than 400,000 issues when checked (November 2026, [drips.network/wave/stellar](https://www.drips.network/wave/stellar)). The approved list skews heavily toward consumer-facing DeFi, RWA, escrow, marketplaces, and payments. Developer infrastructure appears too, but far less densely.

**SDF priorities.** SDF's 2026 framing organizes work around asset adoption and cross-border use, enterprise/institutional adoption, and core network capabilities, with Growth as the largest funding area ([2025 year in review](https://stellar.org/blog/foundation-news/2025-year-in-review), [mandate](https://stellar.org/foundation/mandate)). SCF's RFP track explicitly funds developer tooling ([SCF #45 recap](https://medium.com/stellar-community/scf-45-round-recap-1ecf281821ab)). TTL management is infrastructure the ecosystem needs but does not celebrate.

**Who else is here.** TTL extension appears as scattered issues inside individual DeFi and vault repos (for example, a Soroban vault adding `extend_contract_ttl`, and a lending app adding TTL extension to persistent entries). Dedicated tooling exists: [sorokeep](https://github.com/Ekpemark/sorokeep) is a CLI and daemon that monitors TTLs, sends webhook/Slack/Discord/Telegram/PagerDuty alerts, auto-extends, restores archived entries, and tracks cost. It is the closest direct overlap.

## Idea directions considered

| Direction | Stellar fit | Why it was kept or rejected |
| --- | --- | --- |
| **On-chain TTL watch registry + keeper + dashboard** | High | Selected. Uses the one thing a generic watchdog lacks: a declared, public list. No oracle, no custody. |
| Private TTL watchdog SaaS | High | Rejected as a product direction. Sorokeep already occupies it, and a private watcher has no public-good story for Wave. |
| RWA compliance attestations | Medium | Rejected. Crowded in the approved list and carries a regulatory wall that a solo repo cannot absorb. |
| Anchor/SEP-24 integration test harness | High | Rejected for scope. Valuable, but needs live anchor counterparties and credentials Torch does not have. |
| DEX routing observability | Medium | Rejected. Several approved projects cover routing and analytics; little white space. |
| Grant-milestone escrow | Medium | Rejected. Saturated (escrow is the most common approved category) and closer to regulated payments. |

## Critical review

**Weak spot 1 — the keeper is the product, and someone must pay it.** Extension fees are paid by whoever submits the transaction. A registry without a funded, reliable keeper is a list of good intentions. Torch currently has no funding model for the keeper account. That is a real operational gap, not a scoping detail. Any serious mainnet version needs either a funded public-good keeper or a per-policy sponsorship mechanism.

**Weak spot 2 — two-sided cold start.** Owners must register (why would they, if nobody is watching?) and a keeper must run (why would it, if nothing is registered?). Torch answers this only partially with a working keeper and a public dashboard; the first real cohort has to be recruited, not assumed.

**Weak spot 3 — reports cannot be verified on-chain.** A contract cannot read another contract's TTL, so `last_reported` is a signed claim. That rules out trustless payment for extensions and caps how much the registry can guarantee. It is documented everywhere in the UI rather than hidden.

**Weak spot 4 — Sorokeep overlap.** Sorokeep covers monitoring, alerting, auto-extension, and restore for operators. Torch's difference is the on-chain, permissionless registry and the public dashboard: a contract's liveness policy is visible and transferable, not buried in one team's cron. If that distinction is not made explicit, reviewers will read Torch as a narrower Sorokeep. The honest next step is integration, not pretending the overlap does not exist.

**Weak spot 5 — testnet only, unaudited.** Fine for Wave and demos, not for protecting value. Mainnet requires an audit, a confirmed `maxEntryTtl`, and a funded keeper plan. Nothing in the UI implies otherwise.

**Weak spot 6 — narrow scope can read as a feature.** A reviewer may ask why this is a project rather than an issue in someone's app. The answer is the combination: a registry contract with its own surface, a typed SDK, a keeper, a dashboard, and an issue backlog. That is what makes it a repo, not a patch.

**Ratings.** Stellar fit **5/5** (the mechanism exists only because Soroban archives). MVP feasibility **4/5** (built and verified on testnet; keeper hosting is the remaining gap). Defensibility **2/5** (the registry is easy to copy; the public-good framing and integrations are the moat). Wave fit **3/5** (useful infrastructure, less obvious than a consumer app).

## Verdict

**CONDITIONAL — build it, but position it as public registry infrastructure, not another TTL watchdog.**

The registry survives scrutiny because it solves the discovery problem RPC creates and it makes an unowned public good legible. It does not survive as a private monitoring tool, a payments product, or a mainnet claims machine. The conditions before a strong submission: a live dashboard (done), a working keeper with verifiable testnet extensions (done), a real issue backlog (done), and an honest statement that the hosted keeper and history are not yet deployed (stated).

## What would change this verdict

- A mainnet audit and a funded keeper would move it from conditional to strong.
- A partnership with a wallet or launchpad that registers contracts by default would solve the cold start.
- If Sorokeep or a wallet ships a public on-chain registry with a keeper, Torch's differentiation collapses to UX and should be folded into that project instead.
