# Branch protection for `main`

The CI workflow (`.github/workflows/ci.yml`) has one job: **`checks`**. Protect `main` against direct pushes and require that job.

Apply with the GitHub CLI (needs admin on the repo; a GitHub App token without branch-protection permission returns 403):

```bash
gh api -X PUT repos/T-O-R-C-H/Torch-App/branches/main/protection \
  -H "Accept: application/vnd.github+json" \
  --input - <<'JSON'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["checks"]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "required_approving_review_count": 1,
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
JSON
```

`enforce_admins: false` is deliberate for a solo maintainer: the owner can still merge their own PR when no second reviewer is available, while contributors go through review and green checks. Revisit once a second maintainer is active.

Verify:

```bash
gh api repos/T-O-R-C-H/Torch-App/branches/main/protection \
  --jq '{checks: .required_status_checks.contexts, reviews: .required_pull_request_reviews.required_approving_review_count}'
```
