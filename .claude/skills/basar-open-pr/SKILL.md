---
name: basar-open-pr
description: Run all Basar tests, then commit every uncommitted file and open a pull request in the origin repo, without merging. Stops before committing if any test fails. Use only when the user asks to open, create or raise a PR for the current work in this repo, or runs /basar-open-pr.
argument-hint: "[context] [author: Name <email>] [include: path]"
context: fork
agent: general-purpose
background: false
---

# Open a Basar pull request

Turn everything uncommitted in this checkout into one pull request and give the user its link.

Running this skill is the user's go-ahead to commit, push a branch and open the PR. It is not a go-ahead to merge.

You may be running in a subagent that cannot see the earlier conversation or ask the user anything. Work from the repo and the input below. Where a step says to stop, end with the reason or question as your final reply; the user answers by running the skill again.

## Input from the user

$ARGUMENTS

This may be empty. It can hold:

- `author: Name <email>`: the commit author to use
- `include: <path>`: a file or folder step 3 would otherwise leave out
- anything else: context for the title and description, or a limit on this run, such as a dry run

## Rules

- **Tests come first.** If any test fails or cannot run, do not commit, push or open a PR.
- **Never merge**, enable auto-merge, force-push, or push to `master`.
- **Never drop a file silently.** Every uncommitted file is either in the PR or named to the user as left out.
- **PRs go to the `origin` repo.** Always pass `--repo`; in a fork, `gh` can otherwise target `upstream`.

## Steps

### 1. See what there is

```bash
git fetch origin
git status --short --branch
git log --oneline origin/master..HEAD
gh repo view "$(git remote get-url origin)" --json nameWithOwner,visibility
```

Use the `nameWithOwner` value as `<repo>` below. If there are no uncommitted files and no commits ahead of `origin/master`, say there is nothing to open and stop.

Settle the commit author now, before the slower steps. Use `author:` from the input, else `git config user.name` and `git config user.email`. If neither gives both a name and an email, stop and ask the user to run `/basar-open-pr author: Name <email>`, noting that the address will be visible in the repo. Do not guess from past commits or account names, and do not change their Git settings.

### 2. Get on the right branch

Check whether the current branch already has a PR: `gh pr list --repo <repo> --head <branch> --state all --json number,state,url`.

- **Feature branch, no PR or an open one:** stay on it.
- **`master`, detached HEAD, or a branch whose PR is merged or closed:** create a new branch.
  - With no local commits to carry over: `git switch --no-track -c <new-branch> origin/master`
  - With local commits that belong in this PR: `git switch -c <new-branch>`, and tell the user about them.

Name it for the change: `fix-…` for a fix, or the `NNN-feature-name` from `specs/` for a planned feature. If the switch would overwrite uncommitted work, stop and tell the user. Never stash or discard their changes to get past it.

### 3. Stage everything and check it is safe to publish

```bash
git add -A
git diff --cached --stat
git diff --cached --name-only -z --diff-filter=d | xargs -0 git grep --cached -lIE '(^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}|sk_(live|test)_[A-Za-z0-9]{16,}|sb_secret_[A-Za-z0-9_-]{10,}|AIza[0-9A-Za-z_-]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ|BEGIN [A-Z ]*PRIVATE KEY' --
```

The last command prints only file names, so secret values stay out of the conversation. No output means no match. It catches common formats only, so read the full staged diff too, new files included.

Leave out any file that:

- may hold a secret or personal data, or
- looks like local state from a tool rather than project work, such as caches, session logs, backups or generated agent config.

The exception is a tool-state file the user named with `include:`. Never include a file that holds a real secret, even if it was named; report it instead, without printing the value.

Unstage left-out files with `git restore --staged <path>`; never delete them or edit `.gitignore` for them. Include everything else, even if it is unrelated to the main change, and describe it in the PR.

### 4. Run all tests

If `frontend/node_modules` is missing, run `npm ci` in `frontend/` first. Then:

```bash
make test
```

This runs the backend and frontend tests. Go by its exit code, and do not pipe it, because a pipe hides the exit code. It stops at the first suite that fails.

**If it fails:**

1. Unstage with `git restore --staged .`, leaving every file as it was.
2. Tell the user which tests failed and why, and that no PR was created.
3. Stop. Do not fix, skip or weaken tests unless the user asks. After a fix, start again from step 3.

If files were left out in step 3 and the staged code depends on them, the PR would be broken even though the tests passed. Tell the user and stop.

### 5. Commit

Skip this step if nothing is staged. If the author came from the input, pass it for this commit only with `git -c user.name="…" -c user.email="…" commit`.

Use a short `fix:` / `feat:` / `docs:` / `chore:` subject and a body that says why. Add the commit attribution your instructions give, if any.

### 6. Push and open the PR

```bash
git push -u origin <branch>
gh pr create --repo <repo> --base master --head <branch> --title "<title>" --body-file <file>
```

If the branch already has an open PR, push, then update that PR's description with `gh pr edit` instead of opening another.

Base the description on the whole diff (`git diff origin/master...HEAD`), reading the changed code where the diff alone does not explain why. Write it in plain language with these sections:

```markdown
## What changed
What is different for users or developers, and why.

## How it was changed
The approach and the main files or functions. Call out new dependencies, migrations, config or environment variables.

## Not done yet
What is missing, not possible yet or not verified, and why. Include known limits, manual steps such as migrations or deployment, and any files left out.

## Tests
The `make test` result with counts, and what the tests do not cover.
```

Be honest in "Not done yet". Write "Nothing known" only if you looked and found nothing. This may be a public repo: no secrets, personal details or local paths. End with the PR attribution your instructions give, if any.

### 7. Share the link

Confirm the PR exists and is open with `gh pr view <number> --repo <repo> --json url,state`. Then reply with:

- the PR link, first
- one or two sentences on what it contains
- the test result
- any files left out, why, and that `include: <path>` adds a tool-state file on a later run
- that it has not been merged

Then stop. Merging is the user's decision.
