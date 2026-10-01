# M7 — Stabilise + merge to main

State: in-progress (accepted 2026-10-01)

## Goal
Verify the deployment on GitHub (deferred since M1), merge `docusaurus` into `main`, narrow CI to `main`, tidy the repository and GitHub settings, hand over the upstream notes.

## Deliverables
- Deployment verified on GitHub Pages from the `docusaurus` branch (M1's deferred check), then from `main`.
- `deploy.yml` with `branches: [main]` only; README without the migration note.
- `migration-doc/upstream-spec-notes.md` handed to the firmware repository (its content: spec fixes and three firmware bugs found in M4; the published spec excludes diag-tagged operations).
- `migration-doc/` deleted by the user (after the hand-over); `docusaurus` branch deleted after the merge.
- M1 moved to done together with M7 (its GitHub check is this milestone's step 1).

## Steps
1. **User (GitHub settings, one-time):** Settings → Pages → Source **GitHub Actions**; Settings → Environments → `github-pages` → allow the `docusaurus` branch (or "No restriction"); Actions enabled. Then `git push origin docusaurus`. Check the "Deploy to GitHub Pages" run and https://encedo.github.io/hem-api-docs/ (pages, `/api-tester`, search, an old-style link such as `/hem-api-docs/hem-api/preliminary/quick-start`). If the run fails, the README section "GitHub configuration" lists the two usual causes.
2. **User:** disable the GitBook Git Sync integration for this repository (otherwise GitBook may push `GITBOOK-*` commits to `main` or wipe its space after the merge).
3. **Claude:** `deploy.yml` → `branches: [main]`; remove the migration note from the README; commit `M7: deploy from main only`.
4. **User:** push; open the PR `docusaurus → main`; `pr-check` must be green; merge with a **merge commit** (keeps the milestone history).
5. **User:** confirm the deploy from `main` is green and the site is identical; Settings → Environments → `github-pages`: remove `docusaurus` from the allowed branches; optionally protect `main`.
6. **User:** copy `migration-doc/upstream-spec-notes.md` to the firmware repository (or its issue tracker), then delete `migration-doc/` and the `docusaurus` branch. Optional: `git tag docs-v1.7b api-1.2.2`.
7. Optional server tidy-up (Claude, on request): remove the headless-browser scratch install (`~/.cache/ms-playwright`, the scratchpad `pw/` folder) used for the tester investigation; the apt libraries installed on 2026-10-01 can stay or be removed with `sudo apt-get remove`.

## Acceptance criteria
- Deploy from `main` green; https://encedo.github.io/hem-api-docs/ serves the final site; `pr-check` green on the PR.
- No `migration-doc/` on `main`; no GitBook sync active; `deploy.yml` triggers on `main` only.

## Verification
- Automated: the two workflows.
- User: GitHub settings review, final site check on Pages.

## Open questions
- Merge strategy: merge commit (recommended) or squash?
- Tag the release?

## Conclusions & hand-over
- Step 1 done by the user on 2026-10-01: Pages enabled, branch deploy green, live site verified.
- Step 3 done (this commit): `deploy.yml` triggers on `main` only; README migration note removed. Pushes to `docusaurus` no longer deploy; merge to `main` publishes.
- Remaining (user): step 2 disable GitBook Git Sync; step 4 push + PR `docusaurus → main` + merge (user's choice of strategy); step 5 remove `docusaurus` from the `github-pages` environment rule; step 6 hand over `migration-doc/upstream-spec-notes.md` to the firmware repository, delete `migration-doc/` and the branch.
