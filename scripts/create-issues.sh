#!/usr/bin/env bash
# Create the scoped Torch-App backlog in one run. Safe to re-run: an issue whose
# exact title already exists is skipped.
#
# Requires: gh, authenticated with repo access.
# Usage: ./scripts/create-issues.sh [owner/repo]

set -euo pipefail

REPO="${1:-T-O-R-C-H/Torch-App}"

label() {
  gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force >/dev/null
}

label area/sdk 5319e7 "Typed SDK and transaction building"
label area/web 1d76db "Next.js dashboard and route handlers"
label area/indexer 0e8a16 "Keeper, history and backfill"
label area/docs 0075ca "Documentation and runbooks"
label area/ci c5def5 "CI and repository automation"
label complexity/low c2e0c6 "Under half a day"
label complexity/medium fbca04 "One to two days"
label complexity/high b60205 "Three days or more"
label wave d4c5f9 "Scoped for a Drips Wave contributor"

existing="$(gh issue list --repo "$REPO" --state all --limit 300 --json title --jq '.[].title')"

create() {
  local title="$1" labels="$2" body="$3"
  if grep -Fxq "$title" <<<"$existing"; then
    echo "skip   $title"
    return
  fi
  gh issue create --repo "$REPO" --title "$title" --label "$labels" --body "$body" >/dev/null
  echo "create $title"
}

create "feat(indexer): alert when the keeper account balance is low" \
  "area/indexer,complexity/medium,wave" \
  "## Summary

The keeper pays for every extension from its own account. When that balance runs
out, extensions fail and the registry silently stops protecting anything. Today
the only signal is the failed extension itself, which is too late.

Add a balance check before a pass: read the keeper account balance, compare it
against a configurable floor (\`KEEPER_MIN_BALANCE_XLM\`, default documented), and
send one alert per crossing rather than one per pass.

## Acceptance Criteria

- [ ] Balance is read once per pass, not once per policy.
- [ ] A low balance emits an \`ALERT_WEBHOOK_URL\` payload with type \`balance\`.
- [ ] Re-alerting is rate-limited (for example once per hour) until the balance recovers.
- [ ] A failed balance read is logged as unknown and does not block due extensions.
- [ ] Tests cover: above floor, below floor, repeated passes, unreadable balance.
- [ ] README and \`docs/keeper.md\` document the variable and the alert payload.

## Tech Stack

TypeScript, \`@stellar/stellar-sdk\` (\`server.getAccount\`), Vitest, existing
\`indexer/src/alerts.ts\` webhook shape." \
  >/dev/null

create "feat(web): show keeper liveness from the last reported ledger" \
  "area/web,complexity/medium,wave" \
  "## Summary

\`keeperConfigured\` only proves an address is set. It does not prove the keeper is
running. A registry whose keeper stopped a week ago looks healthy on the
overview.

Derive an honest liveness signal from on-chain data: the newest \`last_reported\`
across active policies, compared with the current ledger. Label it as \"last
reported\", never \"verified\", and show \"no reports yet\" separately from \"stale\".

## Why it matters

The dashboard is the only public monitor for a public good. \"Keeper configured\"
is the most misleading number on the page today.

## Acceptance Criteria

- [ ] Overview shows the newest report ledger and its age in ledgers/days.
- [ ] States are distinct: no reports, recent, stale (thresholded), unknown.
- [ ] The label says reported, not verified, and links to the caveat.
- [ ] A failed read shows unknown, never zero or \"healthy\".
- [ ] Tests cover each state and the boundary between recent and stale.
- [ ] Documented in \`docs/dashboard.md\`.

## Tech Stack

Next.js route handlers, \`@torch/sdk\` reads, React, Vitest." \
  >/dev/null

create "feat(indexer): expose Prometheus metrics for passes and extensions" \
  "area/indexer,complexity/high,wave" \
  "## Summary

Operators currently parse JSON log lines. Add an opt-in metrics listener with
counters and gauges for passes, scanned policies, due policies, extensions,
failures, and the age of the last successful pass.

## Acceptance Criteria

- [ ] Metrics are disabled unless \`METRICS_PORT\` is set; no new required env.
- [ ] Exposes \`torch_keeper_passes_total\`, \`torch_keeper_extensions_total\`,
      \`torch_keeper_failures_total\`, \`torch_keeper_due\`, \`torch_keeper_last_pass_timestamp_seconds\`.
- [ ] Listener binds to localhost by default and never exposes secrets.
- [ ] A port already in use fails startup with a clear error.
- [ ] Tests cover counter increments and the disabled default.
- [ ] README documents the Render port requirement.

## Tech Stack

TypeScript, Node \`http\`, Vitest. No scraping agent bundled." \
  >/dev/null

create "feat(web): paginate extension history beyond 50 rows" \
  "area/web,complexity/medium,wave" \
  "## Summary

\`/api/policies/[id]/history\` returns at most 50 rows with no cursor. A policy
extended every month for four years silently loses older rows with no
indication that more exist.

Add cursor or offset pagination and a \"load older\" control, keeping the
history-start disclaimer visible.

## Acceptance Criteria

- [ ] API accepts a bounded cursor/offset and returns whether more rows exist.
- [ ] The detail page loads older rows without losing the history-start note.
- [ ] The default response stays 50 rows.
- [ ] Invalid cursors return a validation error, not a 500.
- [ ] Tests cover first page, last page, and an empty page.
- [ ] \`docs/developer.md\` documents the parameter.

## Tech Stack

Next.js route handlers, Postgres (\`postgres\`), React, Vitest." \
  >/dev/null

create "feat(indexer): make the per-pass work cap configurable" \
  "area/indexer,complexity/low,wave" \
  "## Summary

\`MAX_WORK_PER_PASS = 10\` is hardcoded in \`indexer/src/keeper.ts\`. That is a
sensible default, but an operator with many due policies cannot tune it without
editing code, and a careful first run may want a cap of 1.

Wire it to \`KEEPER_MAX_WORK_PER_PASS\`, validated to a sane range.

## Acceptance Criteria

- [ ] Env var defaults to 10 and is clamped to 1..100 at startup.
- [ ] Invalid values fail startup with a clear message.
- [ ] Shutdown still finishes the current item.
- [ ] Tests cover default, custom, and invalid values.
- [ ] README and \`docs/keeper.md\` updated.

## Tech Stack

TypeScript, zod config, Vitest." \
  >/dev/null

create "feat(scripts): restore archived contracts with RestoreFootprintOp" \
  "area/indexer,complexity/high,wave" \
  "## Summary

Torch extends TTLs; it deliberately refuses archived targets. That leaves an
operator with a dead contract and an alert but no tool. Add an explicit,
separate restore command (not part of the automatic keeper) that simulates and
submits \`RestoreFootprintOp\` for a target's instance and code.

## Why it matters

Archival is the failure the whole project exists to prevent. Refusing to repair
it is defensible for the automatic loop; refusing to provide any path at all is
not.

## Acceptance Criteria

- [ ] \`pnpm --filter @torch/indexer restore --target C...\` requires an explicit flag and prints the simulated cost before submitting.
- [ ] Refuses a live contract (\"nothing to restore\") without submitting.
- [ ] Handles instance-only and code-only archival distinctly.
- [ ] Never runs from the keeper loop; no automatic restore.
- [ ] Tests cover live, archived instance, archived code, and simulation failure.
- [ ] \`docs/keeper.md\` documents the command and its risks.

## Tech Stack

TypeScript, \`@stellar/stellar-sdk\` (\`Operation.restoreFootprint\`, \`SorobanRpc\`), Vitest." \
  >/dev/null

create "test(sdk): cover TTL batching above 200 ledger keys" \
  "area/sdk,complexity/low,wave" \
  "## Summary

\`readContractTtls\` batches 200 ledger keys per RPC request and deduplicates Wasm
hashes. The batching path is the part most likely to break silently when a
registry grows.

Add tests with 201+ unique targets and with many targets sharing one Wasm hash.

## Acceptance Criteria

- [ ] 201 targets produce two instance-entry requests.
- [ ] Shared Wasm hashes produce one code-entry request per unique hash.
- [ ] Results preserve input order and deduplicate targets.
- [ ] A missing instance and a missing code entry still map to the documented states.
- [ ] No live RPC calls; the server is stubbed.

## Tech Stack

TypeScript, Vitest, \`@stellar/stellar-sdk\` XDR fixtures." \
  >/dev/null

create "test(web): cover contract error mapping in every API route" \
  "area/web,complexity/medium,wave" \
  "## Summary

The UI depends on contract errors being decoded consistently (policy not found,
bounds out of range, owner limit, future report). Coverage is partial, so a
regression could turn a 404 into a 500 or a clear message into raw XDR.

Add route-level tests for each documented contract error across registry,
policy, detail, prepare, and submit routes.

## Acceptance Criteria

- [ ] Each code in \`CONTRACT_ERRORS\` has at least one route test.
- [ ] \`PolicyNotFound\` stays 404 with \`neverReused: true\`.
- [ ] Validation errors stay 400; RPC failures stay 502; missing env stays 503.
- [ ] Responses never expose a secret or a raw transaction XDR in \`message\`.
- [ ] Tests do not call the live RPC.

## Tech Stack

Vitest, Next.js route handlers, mocked \`@torch/sdk\`." \
  >/dev/null

create "ci: add a read-only testnet conformance check" \
  "area/ci,complexity/medium,wave" \
  "## Summary

Nothing in CI proves the SDK still matches the deployed registry: constants,
function names, and decoded shapes could drift and only fail at runtime.

Add a scheduled/manual job that reads \`count()\`, \`admin()\`, \`keeper()\`, one
policy page, and both TTLs from testnet, then asserts the shapes the SDK
promises. No writes, no secrets.

## Acceptance Criteria

- [ ] Runs on a schedule and via \`workflow_dispatch\`, not on every PR.
- [ ] Fails on a missing function or a decoded shape mismatch.
- [ ] Skips cleanly with a clear message when testnet RPC is unreachable/rate-limited.
- [ ] Never writes a transaction and never needs \`KEEPER_SECRET_KEY\`.
- [ ] Constants are checked against the contract spec values.
- [ ] Documented in the README scripts table.

## Tech Stack

GitHub Actions, Node 24, pnpm, \`@torch/sdk\`." \
  >/dev/null

create "docs: add a keeper funding and key-rotation runbook" \
  "area/docs,complexity/low,wave" \
  "## Summary

The docs explain how the keeper works, but not what an operator does when the
account runs low or the key needs rotating. Those are the two operational
moments that decide whether a contract stays alive.

Write a short runbook with exact commands and expected output.

## Acceptance Criteria

- [ ] Funding: how to check the balance, how much headroom to keep, what happens when it runs out.
- [ ] Rotation: \`set_keeper\` from the admin, restart ordering, how to verify the new signer, rollback.
- [ ] Emergency: what to do when extensions are failing and the dashboard shows due > 0.
- [ ] No secret values or account-specific balances are committed.
- [ ] Linked from \`docs/keeper.md\` and the README.

## Tech Stack

Markdown, Stellar CLI examples." \
  >/dev/null

create "feat(web): export a policy's extension history as CSV" \
  "area/web,complexity/low,wave" \
  "## Summary

Owners and reviewers need extension history outside the browser. Add a CSV
export from the detail page using the same rows the table shows, with the
history-start caveat in the filename or header.

## Acceptance Criteria

- [ ] Export contains the same bounded rows the API returned, not fabricated ones.
- [ ] Includes policy id, target, extended-at ledger, report ledger/hash, source.
- [ ] Unavailable history disables the action with a reason.
- [ ] No secret or database URL is included.
- [ ] Test covers header and row serialization.

## Tech Stack

React, TypeScript, existing history response types." \
  >/dev/null

create "chore(ci): check SDK constants against the deployed contract" \
  "area/ci,area/sdk,complexity/medium,wave" \
  "## Summary

\`MIN_THRESHOLD\`, \`MAX_EXTEND\`, \`MAX_POLICIES_PER_OWNER\`, and \`LIST_LIMIT_MAX\` are
copied into the SDK by hand. If the contract changes them, the app keeps
validating against stale numbers.

Add a check that reads the contract's published spec (or the constants file in
the contract repo at a pinned commit) and fails when the SDK copy drifts.

## Acceptance Criteria

- [ ] The source of truth and the pinned version are stated in the job.
- [ ] Drift fails with the expected and actual value for each constant.
- [ ] The check is read-only and runs in CI without secrets.
- [ ] A documented update procedure exists for an intentional contract change.
- [ ] \`docs/developer.md\` mentions the check.

## Tech Stack

GitHub Actions, Node, TypeScript." \
  >/dev/null

create "test(indexer): cover archived and unknown TTL keeper paths" \
  "area/indexer,complexity/low,wave" \
  "## Summary

\`selectDue\` skips archived targets and unknown TTLs, but the end-to-end keeper
behaviour for those paths (alert, log, no submission) is not covered. Those are
exactly the paths that must never submit a transaction.

## Acceptance Criteria

- [ ] An archived target produces an \`archived\` alert, no extension, no report.
- [ ] An unknown effective TTL is skipped and logged, never treated as 0.
- [ ] A paused policy is skipped even when its target is due.
- [ ] A due policy above the per-pass cap is left for the next pass.
- [ ] No live RPC calls.

## Tech Stack

Vitest, mocked \`@torch/sdk\`, \`indexer/src/keeper.ts\`." \
  >/dev/null

create "a11y: audit the dashboard keyboard and screen-reader flow" \
  "area/web,complexity/medium,wave" \
  "## Summary

The dashboard renders countdowns, tables, and a wallet flow, but there has been
no accessibility pass. Do a focused audit and fix what it finds.

## Acceptance Criteria

- [ ] Keyboard-only run: register form, policy table, detail controls, wallet connect.
- [ ] Every control has an accessible name; focus is visible and ordered.
- [ ] Tables have captions/headers; countdowns are not live regions.
- [ ] Unknown and error states are announced once, not on every tick.
- [ ] Documented findings, including anything deferred with a reason.
- [ ] No layout regressions at 375px or 1440px.

## Tech Stack

React, Next.js, Playwright for keyboard checks, manual screen-reader pass." \
  >/dev/null

echo "done: $REPO"
