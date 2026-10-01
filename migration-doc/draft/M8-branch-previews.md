# M8 — Branch previews on GitHub Pages (optional, not scheduled)

State: optional draft (recorded 2026-10-01 at the user's request; not scheduled). If `migration-doc/` is deleted at the end of M7, move this file to a GitHub issue or an appendix of `AGENTS.md`.

## Goal
Keep the normal deployment for `main` (site root) and additionally publish every push to selected branches as a preview at `https://encedo.github.io/hem-api-docs/preview/<branch>/`, removed again when the branch is deleted.

## Why it needs assembling
A repository has one GitHub Pages site and every deployment replaces it entirely; there is no built-in per-branch preview. Previews therefore have to be assembled into the single site: the `main` build at the root, each branch build in its own folder. Previews on a user-account Pages site are public.

## Deliverables
- `docusaurus.config.ts`: `baseUrl` read from `DOCS_BASE_URL` (default `/hem-api-docs/`); for previews `noIndex: true` and an announcement bar naming the branch (`DOCS_PREVIEW_BRANCH`). Spec download, API tester, redirects and search already derive from `baseUrl`.
- `.github/workflows/deploy.yml` rewritten for the storage-branch design below (one job for `main`, one for preview branches, one for the `delete` event, a concurrency group serialising pushes to `gh-pages`).
- A `gh-pages` branch holding the assembled site; `.nojekyll` at its root (produced by the Docusaurus build of `main`).
- GitHub settings: Pages source switched from "GitHub Actions" to "Deploy from a branch: `gh-pages` / (root)"; the `github-pages` environment branch rule updated accordingly.
- README/AGENTS.md: preview URL scheme, branch pattern, cleanup behaviour.

## Steps (recommended design: `gh-pages` storage branch)
1. Push to `main` → build with `DOCS_BASE_URL=/hem-api-docs/` → check out `gh-pages` → delete everything at its root except `preview/` → copy the build in → commit and push.
2. Push to a branch matching the chosen prefix pattern (e.g. `preview/*`; see open questions) → `SAFE=<branch with "/" replaced by "-">` → build with `DOCS_BASE_URL=/hem-api-docs/preview/$SAFE/` → replace `preview/$SAFE/` on `gh-pages` → commit and push.
3. `delete` event for such a branch → remove `preview/$SAFE/` on `gh-pages` → commit and push.
4. `pr-check.yml` stays as the build check for pull requests.
5. Optional: generate `preview/index.html` listing the current preview folders.

Alternative (stateless): keep the Actions-based deploy and, on every push, rebuild `main` plus every matching branch into one artifact (`main` at the root, branches under `preview/`). No storage branch and no cleanup job (deleted branches disappear at the next deploy), but deploy time and artifact size grow with the number of branches, and the `github-pages` environment must allow every deploying branch.

## Acceptance criteria
- Push to a matching branch → `https://encedo.github.io/hem-api-docs/preview/<branch>/` serves that build with the banner and `<meta name="robots" content="noindex">`.
- Push to `main` → root updated; preview folders untouched.
- Delete the branch → its folder is gone.
- Lint, checker, typecheck and build steps unchanged.

## Verification
- Automated: the workflows.
- User: the three URL checks above.

## Open questions
- Branch prefix pattern (`preview/*`? `feature/*`? all except `main`?).
- Preview index page: yes/no.
- Storage-branch design (recommended) or the stateless alternative.

## Conclusions & hand-over
_(not started)_
