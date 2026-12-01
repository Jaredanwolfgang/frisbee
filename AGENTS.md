# Tiga Frisbee project

This checkout is the source of truth for the shared site at https://jaredan.site/frisbee/.
The GitHub repository is `git@github.com:Jaredanwolfgang/frisbee.git` and its default branch is `main`.

## Collaboration and review

- Before starting, inspect the working tree and fetch the latest `origin/main`. Preserve unrelated local changes.
- Create a task-specific branch from the latest `origin/main`, for example `codex/short-description`. Keep each branch focused on one change.
- Make the requested changes, run the relevant checks, and commit them on the task branch. Never commit directly to `main` or force-push.
- Push the branch and open a pull request targeting `main`. Describe the user-visible change, checks performed, and any limitations or deployment considerations. Link the PR in the handoff.
- The repository owner reviews the PR. Do not merge, enable auto-merge, or deploy the PR before the owner approves it. After approval, merge only when the owner has also authorized the merge. Address review feedback on the same branch and rerun affected checks.
- If a branch, push, or PR cannot be created, leave the work reviewable and report the precise blocker. Do not bypass review by pushing to `main` or deploying a branch.

## Verification

- Run checks appropriate to the change and report their results in the PR.
- For changes affecting storage or the tactic model, run `python3 -m unittest discover -s tests` and `node scripts/verify-catalog.cjs` before requesting review.
- For interface changes, check relevant mobile and desktop flows when available. State clearly when real-device verification was not possible.

## Production deployment

- Deploy only after owner review and merge, and when deployment has been authorized. Deploy the actual merged commit on `origin/main`, not the PR branch or an assumed merge SHA.
- Use `bash scripts/deploy.sh Aliyun-RMMT` from a clean checkout whose HEAD matches `origin/main`. Verify service health and the deployed revision afterward.
- Production runs at `/root/frisbee` on Aliyun-RMMT. Preserve `/root/frisbee/data`, `.env`, backups, existing browser backups, and all other routes on the main site. Do not deploy the historical `work/disc-playbook/` implementation.
- Never commit editor credentials, cookies, runtime databases, backups, or users' tactics.

## Product invariants

- Visitors can read the shared library. Writes require the editor cookie/key. Team-member sessions remain separate from editor access.
- Preserve mobile landscape/fullscreen, offensive and defensive roles, step playback, and quick creation and search.
- Drill demonstrations support 1–7 total players, including defenders. Ordinary tactics support at most 7 players per side.
- Do not reintroduce favorites, public self-registration, or a marketing hero. Team members use administrator-managed identities and personal passcodes.
- Migrations must preserve existing data; conflicting browser backups must be kept as copies rather than overwrite team edits.
