# Contributing to Torch

Torch is an open-source registry, keeper and dashboard for Soroban contract TTLs. Contributions are welcome, including from Drips Wave contributors. Read the [open issues](https://github.com/T-O-R-C-H/Torch-App/issues) before starting; every issue states its acceptance criteria.

## Where the work lives

| Repo | Contents |
| --- | --- |
| [`Torch-contract`](https://github.com/T-O-R-C-H/Torch-contract) | Rust registry contract, spec, deploy script, protocol docs |
| `Torch-App` (this repo) | TypeScript SDK, Next.js dashboard, keeper/indexer |

Contract behaviour changes belong in the contract repo. If a task needs both, open the contract issue first and link it with `Depends on`.

## Local setup

Requirements: Node.js 24+ and pnpm 12.

```bash
pnpm install
cp .env.example apps/web/.env.local   # optional: the web server defaults to testnet
pnpm dev                              # http://localhost:3000
```

The keeper needs `KEEPER_SECRET_KEY` (a funded testnet key matching the registry's keeper) and the three chain variables. `DATABASE_URL` is optional; without it the keeper still extends TTLs but records no history.

Never commit `.env.local`, a secret key, or a database URL. CI runs `scripts/check-client-secrets.mjs` against the built client bundle.

## Checks

Run all four before opening a pull request:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Tests live next to each package (`packages/sdk/test`, `apps/web/test`, `indexer/test`). Add a test for changed behaviour; do not weaken or skip an existing assertion to make a failure pass.

For UI changes, start the app and run the browser pass:

```bash
node scripts/browser-check.mjs   # 1440px and 375px, writes screenshots to artifacts/
```

## Commits and pull requests

- Conventional commits: `type(scope): description`, for example `fix(indexer): record start ledger on backfill`.
- One logical change per commit. Stage specific files; do not use `git add .`.
- Keep pull requests focused. Unrelated refactors belong in their own PR.
- Reference the issue in the PR body (`Closes #12`). Wave points are awarded against the linked issue.
- Describe what you verified, not just what you changed. State anything you could not verify.

## Code rules that matter here

- The chain is the source of truth. Postgres stores extension history only; never add a policy, ownership or active-flag table.
- Never render unknown data as zero. A failed TTL read is `unknown`; a missing policy is 404, not an empty policy.
- `extend_to` is an absolute floor, not an increment.
- `count()` is the next id, not the live policy count.
- `last_reported` means "reported by the keeper", not "verified".
- Keep the SDK free of browser-only assumptions; the keeper imports the same code.
- No mainnet switch, payments, tokens, custody, app accounts, or wallets beyond Freighter.

## Docs

User-facing behaviour changes must update [`docs/`](docs/README.md) and the README if a command or environment variable changes. Protocol mechanics belong in the contract repo's docs site.

## Security

Do not open a public issue for a vulnerability. Follow [`SECURITY.md`](SECURITY.md).

## License

By contributing you agree that your contribution is licensed under the MIT license in [`LICENSE`](LICENSE).
