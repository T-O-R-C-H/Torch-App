# Demo recording runbook

A three-minute recording that shows the product working, not slides. Record at 1440×900. No cuts that hide a loading or error state; if something fails, keep it and explain it.

## Before recording

- Freighter installed, on **Testnet**, funded with testnet XLM. The owner account must be the one that will register the policy.
- The deployed dashboard open at <https://torch-app-ashen.vercel.app>.
- Explorer tab ready: <https://stellar.expert/explorer/testnet/contract/CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P>.
- A target contract address that is live and not already at its threshold. Use a fresh throwaway contract, not the registry itself, so `extend_to` can be demonstrated without changing anything important.
- Terminal ready with `pnpm keeper` configured, only if you will show a real pass. Do not fake log lines.

## Shot list

1. **Overview (0:00–0:25).** Read the ledger and next policy id aloud. Point out that "next policy id" is `count()`, not the live count, and that "keeper configured" is not a liveness claim.
2. **Register (0:25–1:20).** Enter the target, threshold `1000`, `extend_to` `2000000`. Click through the simulation step, show Freighter's signature prompt, sign, and wait for the success state. Show the new policy id.
3. **Detail (1:20–2:00).** Show the instance and code clocks separately, the shorter effective clock, and the "reported by the keeper" wording. Pause the policy and show that it stays readable; resume it.
4. **Chain proof (2:00–2:25).** Open the explorer, paste the policy id's transactions, show the `register` transaction. If a keeper extension landed, show the `extendFootprintTtl` transaction and the `report`.
5. **Honesty (2:25–2:50).** Open `/api/health` and show `rpc: true`. Open the history section: if the hosted keeper is not deployed, show the exact "history unavailable" reason and say the keeper is deployed separately. Do not describe history as live.
6. **Close (2:50–3:00).** One sentence on the problem and where the repos are.

## If a write fails on camera

Keep recording. Read the message, explain what it means, and show the server-side simulation rejection if that is the cause. A demo that hides a failure is worse than one that handles it correctly.

## Upload

YouTube (unlisted is fine) or Loom. Add the link to `SUBMISSION.md` and the README. Title: `Torch — Soroban TTL registry (testnet demo)`.

## What not to claim on the recording

- Do not call `last_reported` "verified".
- Do not say mainnet, production, audited, or trustless payments.
- Do not show the keeper's secret key or any `.env` contents.
- Do not describe the Postgres history as live while the Render worker is undeployed.
