# Security policy

Torch is **unaudited** and deployed to **Stellar testnet only**. It holds no funds, has no token, and has no mainnet deployment. Do not use it to protect production value.

## Reporting a vulnerability

Email **ademolabuild@gmail.com** with:

- a description of the issue and the affected component (contract, SDK, web, indexer)
- reproduction steps or a proof of concept
- the commit or deployment you tested
- whether you intend to disclose publicly, and when

Do not open a public GitHub issue, and do not test against other people's deployments or accounts. Please give us 90 days to fix and deploy before public disclosure, or less if the issue is already public.

There is no paid bug bounty. Credit is given in the fix commit and release notes unless you ask otherwise.

## Scope

In scope:

- `packages/sdk`: transaction building, submission, network checks, TTL decoding
- `apps/web`: `/api/tx/prepare` and `/api/tx/submit`, owner authorisation, secret leakage into the client bundle
- `indexer`: keeper signer handling, key validation, report/extension ordering, event decoding
- The deployed dashboard's server routes

Out of scope:

- The registry contract itself — report those to [`Torch-contract`](https://github.com/T-O-R-C-H/Torch-contract/security)
- Stellar core, Soroban, Soroban RPC, Freighter, or Vercel/Render infrastructure
- Testnet-only issues with no path to mainnet impact (still useful, but lower priority)
- Findings that require a compromised maintainer key or a already-compromised host

## Known and accepted limitations

- Testnet only; archival recovery (`RestoreFootprintOp`) is not implemented.
- The keeper's report is an operational claim. A contract cannot read another contract's TTL, so reports are not verifiable on-chain.
- Anyone can extend any entry; that is CAP-0046-12 by design, not a vulnerability.
- Freighter is the only wallet. There are no server-held user keys.
