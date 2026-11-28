---
name: code-review
description: Use when asked to review code in bill-pro-max-frontend — local uncommitted changes, a branch against its base, or a GitHub pull request (also run by the code-review GitHub workflow). Loads only the repo rules that govern the changed files (map.json → rules/*.md) and reports verified findings with rule IDs.
---

# Code review (BillProMax frontend)

Thin router. The rules live in `rules/*.md`; `map.json` says which rules govern which paths; the scripts do the file listing and matching so you load only what the diff needs. Paths below are relative to this skill's folder; run commands from the repo root.

## 1. Target

| Request | Args |
|---|---|
| "review my changes" / nothing given | *(none)*: staged + unstaged + untracked vs `HEAD` |
| a branch, "before I raise the PR" | `--base <base>` (default `main`; a stacked branch uses its parent) |
| a PR number or URL | `--pr <N>` |

```bash
bash .claude/skills/code-review/scripts/diff-files.sh <args>            # changed files
bash .claude/skills/code-review/scripts/diff-files.sh <args> | node .claude/skills/code-review/scripts/match.mjs
```
No local changes → say so and offer `--base main`. Nothing to review → stop.

## 2. Load context (only what `match.mjs` printed)

- Read every `LOAD` doc. `CORE-ONLY` files get the core rules only.
- Read a `DEEP` doc only when the diff changes the logic that doc describes (e.g. change-gate flow, not a renamed import in a billing page).
- `SIBLING <path>` is the backend repo for contract checks; when it says "not found", report those checks as **not verified**.
- Get the diff: `diff-files.sh <args> --patch`. For anything over ~300 lines write it to a scratch file and read it in parts.

## 3. Review

For each hunk, check it against the loaded rules **and** for plain bugs (`CORE-01`..`03`). Read the surrounding code, callers and tests you need to be sure; the diff alone is rarely enough.

**Large diff** (more than ~15 files, ~800 changed lines, or 4+ rule docs) and a subagent tool is available: give each subagent one rule doc (or a related pair) plus only the files it matched and the patch file path; ask for candidate findings in the output format below. Without subagents, go rule doc by rule doc. Either way, you do step 4 yourself.

## 4. Verify (drop false positives)

For every candidate:
1. Re-read the code at the cited line on the reviewed revision; confirm the failure needs no imagined precondition.
2. Write the concrete failure: input/state → wrong result.
3. Score confidence 0–100. Keep ≥ 80. A direct breach of an explicit rule you can quote scores high; "might be cleaner" scores low.
4. Drop anything prettier/eslint/`tsc`/`check-design-tokens` catches, style-only points, and issues in untouched code the change does not affect.

## 5. Report

Severity: `important` (bug or rule breach this change adds), `nit` (minor, worth fixing), `pre_existing` (real bug the diff sits next to but did not cause). Most severe first.

**Local** (the developer reading in a terminal): each finding with `file:line`, severity, rule ID (or `CORE-01` for a plain bug), summary, failure scenario and fix. If a findings-report tool exists (e.g. `ReportFindings`), use it once with all verified findings; otherwise print a Markdown list. Mention any cross-repo check you could not verify.

**GitHub PR** (`GITHUB_ACTIONS=true`): the reader is the PR author. Write for them, in plain language. Post nothing about how the review ran: no rule IDs or rule docs, no PR/run numbers, no file counts, no checks or tests you ran, no "not verified" lines unless the author must act on one.

- One inline comment per finding, on its line (the inline-comment tool if present, else `gh pr comment`):
  ```
  **Must fix:** <what is wrong, one sentence>        (nit → **Suggestion:**, pre_existing → **Existing issue:**)

  <when it breaks and what the user/data sees, 1–2 sentences>

  **Fix:** <what to change, 1 sentence; a ```suggestion``` block when it is a small exact edit>
  ```
- Then one summary comment (`gh pr comment <N> --body-file -`):
  ```
  ## Code review

  <one sentence verdict, e.g. "Two issues to fix before merging." / "Looks good, no issues found.">

  - **Must fix:** <short title> (`path/file.ts`)
  - **Suggestion:** <short title> (`path/file.ts`)
  ```
  No findings → just the heading and "Looks good, no issues found." If a needed change in the other repo is missing, add one bullet saying what and where.
- Never approve, request changes, push or merge.

## Maintaining

- New source folder or file pattern → add its glob to a rule in `map.json` (or to `ignore`). `npm run lint` runs `match.mjs --check`, which fails when a tracked file has no rule, a doc is missing, or a rule doc is not in the map.
- Rule docs: short checklists (aim ≤ ~60 lines), one ID per rule (`FE-<AREA>-NN`), point to `docs/features/*` for detail instead of copying it. When a rule and the code disagree, the code wins: fix the rule.
- Tests for the scripts: `node --test .claude/skills/code-review/scripts/match.test.mjs` (part of `npm run review:check`).
