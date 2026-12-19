# Install Nemotron Desk V7.7.3 on Windows

V7.7.3 changes only the chatbot (see CHANGES-V7.7.3.md). Sync behaviour is
unchanged. No database migration, new provider key, new environment variable
or new service is required for an existing configured deployment.

## 1. Choose the project folder

Open PowerShell inside a working Git clone of the deployment repository.
Press Q to exit a scrolling Git report. Run each command as one line.

~~~powershell
git rev-parse --show-toplevel
git status
git remote -v
git pull --ff-only origin main
~~~

Confirm the folder is the top level of the intended repository and you are on
`main`. Save local edits before replacing files, including any still staged,
and finish any active merge or rebase first. Keep your `.git` folder and
environment files. If `git pull` fails, check the branch history before
replacing any files.

## 2. Extract and verify

The ZIP has `package.json`, `api`, `lib` and `public` at its root. It contains
no secrets, dependencies or Git history. If the file is in Downloads, extract
it directly into your chosen project root.

~~~powershell
Expand-Archive -LiteralPath "$HOME\Downloads\Nemotron-V7.7.3-Release.zip" -DestinationPath . -Force
~~~

Use Node 20 or newer (Node 24 was used for validation). Dependencies are
unchanged from V7.7.2. On a fresh clone, or if a package is missing, reinstall
from the lockfile (requires registry access):

~~~powershell
npm ci --include=optional
~~~

Run the offline checks:

~~~powershell
npm run verify
$LASTEXITCODE
~~~

Expect **206 passing Node tests, 82 regression checks and exit code 0**.
Simulated provider failures in the test output are intentional. These checks
use mocked providers; they do not test live keys, the database or deployment.

## 3. Stage the whole release and check

Stage the whole extracted release rather than a subset of paths — staging a
subset is how a hybrid of new and old files gets deployed. Exclude secrets
and unrelated local files.

~~~powershell
git status --short
git add -A
git status --short
git --no-pager diff --cached --stat
git diff --cached --check
~~~

Review the staged list before committing. Nothing secret (`.env*`, key files)
and no `node_modules` should be staged. Then commit and push:

~~~powershell
git commit -m "Add deterministic quality gates in Nemotron Desk V7.7.3"
git push origin main
~~~

If the push is rejected, inspect incoming commits and resolve conflicts before
retrying. Avoid force pushing. Vercel must be connected to this repository and
branch for pushes to trigger a deployment.

## 4. Confirm the deployment

Open `/api/chat` on the deployed site and confirm it reports **release
7.7.3**, with the expected database and provider configuration flags true. A
configured flag means a setting is present; it does not validate access,
provider availability or billing.

## 5. Live smoke test (uses a little provider quota)

Use a fresh temporary chat. Keep Web off unless a step says otherwise.

1. **Basic Instant:** Auto, Instant, Deep thinking off. Ask for the result of
   17 + 28 in digits only. Expect `45`, quickly.
2. **Connection check:** open chat settings from the model name and select
   **Test connection**. It should finish well inside a minute; Instant now
   has a 35-second first-token budget.
3. **Manual model:** select Nemotron Ultra and ask a short reasoning question.
   The answer label should show Ultra (manual selection stays locked).
4. **Photo with a text-only model:** with Ultra still selected, attach one
   photo and ask what it shows. Super VL now describes the photo for Ultra;
   the description should appear once, not duplicated.
5. **Follow-up turn:** ask a follow-up without a new photo. It should answer
   normally and not re-describe the old photo.
6. **Spreadsheet export:** ask for a small table with a totals row, download
   the XLSX/CSV, and open it. Simple totals (SUM etc.) may calculate; no
   other cell should run as a formula.
7. **Remote image:** ask for a Markdown image link to an external site. It
   should not auto-load in the answer.
8. **Multipart quality:** in a fresh temporary chat with Auto and Web off,
   run the five-challenge evaluation. It should use the multipart quality
   pipeline and return exactly five main headings without visible recounting
   or self-correction. For a Sonnet comparison, use the blind harness in
   `tests/compare.mjs` rather than judging one unblinded run.

If a short test repeatedly fails, check provider status and the Model failure
entry in the Vercel logs. Share only the status, model, stage, elapsedMs and
any transport code when requesting help. Keep credentials private.

## 6. Rollback

No schema or environment changes were made, so rolling back is just
redeploying the previous commit in Vercel, or reverting the V7.7.3 commit and
pushing again.
