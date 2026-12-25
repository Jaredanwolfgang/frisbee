# Tiga Frisbee project

This checkout is the source of truth for the shared site at https://jaredan.site/frisbee/.
The GitHub repository is `git@github.com:Jaredanwolfgang/frisbee.git` and its default branch is `main`.

## Project map

- `dist/` contains the maintained front-end source, not a disposable build directory. `index.html` loads the plain JavaScript and CSS files in order; keep that order and `scripts/prepare-assets.py` in mind when adding or renaming assets. Deployment creates versioned copies and a bundle under `dist/assets/` on the server.
- Tactics and Drill: `dist/app.js`, `catalog.js`, `roster.js`, `playback.js`, `drill-preview.js`, `drill-journal.js`, and `ai-ui.js`. Mobile interaction and startup helpers include `mobile-ui.js`, `mobile-viewport.js`, `tap.js`, `hold-gesture.js`, and `startup.js`.
- WFDF and AI reference material: `dist/rules-search.js`, `dist/wfdf/` (rules index, visuals, and source notice), and `dist/knowledge/` (tactics terminology). `server/ai.py` handles retrieval, model requests, and tactic-plan validation.
- Team center, training, matches, and discussions: `dist/team-hub.js`, `stats.js`, `team-metrics.js`, `team-messages.js`, `discussion.js`, `discussion-text.js`, `bili-video.js`, and `video-review.js`. Member-only training posts use `reflections.js` and `reflections.css`. The site and review companion share `dist/reactions.js` and `dist/reactions.css` for comment reactions. Desktop review shares `dist/review-sync/reminders.js` with the optional Chrome companion. Its floating window and sidebar share `panel.js`, `threads.js` (full discussions), and `composer.js` (mentions, visibility, replies, and timing). Load the unpacked ZIP produced by `scripts/prepare-assets.py` on a temporary copy of `dist/` because it includes the shared `discussion-text.js` and `lite-markdown.js` parsers, icon, and font. Shared lightweight Markdown is in `lite-markdown.js`, `markdown-editor.js`, and `markdown.css`; presentation styles include `styles.css`, `team.css`, and `typography.css`.
- `server/app.py` is the Python HTTP API and tactic store; `server/stats.py` manages team, training, match, and discussion data; `server/team.py` handles member credentials, avatars and training photo compression; `server/video.py` handles video links. `server/seed.json` is initial example data, not the live database.
- `tests/` contains Python unit and API tests; `scripts/verify-*.cjs` contains targeted JavaScript checks. `scripts/dev.py` runs the local full-stack preview; `scripts/` also contains rule import, asset preparation, deployment, and maintenance tools.
- `.github/workflows/check.yml` defines the GitHub Actions checks. `compose.yaml`, `Dockerfile.api`, and `nginx.conf` define the production services and routing; `.env.example` documents configuration without real credentials. Runtime `data/`, `.env`, and backups are private and must not enter Git.

## Local development

- Install Python dependencies from `requirements.txt` in a virtual environment; Node.js is needed for JavaScript verification. Run `npm run dev` for the preview at `http://127.0.0.1:4175/frisbee/`. It uses `data/dev.sqlite3` by default; set `FRISBEE_PREVIEW_DB` for an isolated database. Never point a preview or test at production data.
- Consult `README.md` for detailed feature and test notes, but follow this file's collaboration and deployment rules if an older README command conflicts with them. In particular, do not follow the old direct-to-`main` update example.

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
- Reuse the workspace insets, gaps and panel padding in `dist/styles.css` and the text roles in `dist/typography.css`. Keep theme-specific decoration independent of layout. The two statistics tables share their sizing rules in `dist/team.css`.
- With Chrome installed, run `npm ci` and `npm run test:layout` for the responsive checks. Use `npm run test:layout -- --full` to test additional viewport sizes and theme combinations.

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
