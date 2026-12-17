# Install Nemotron Desk V7.5 on Windows

## 1. Choose the project folder

Open PowerShell inside a working Git clone. Press Q to exit a scrolling Git report. Run each command as one line.

~~~powershell
git rev-parse --show-toplevel
git status
git remote -v
~~~

Confirm the folder is the top level of the intended repository. Save local edits before replacing files, including any still staged. Finish any active merge or rebase first. Keep .git and your environment files.

If Git says the folder is not a repository, preserve that folder. You can make a separate fresh clone with these commands if the repository below is still your deployment source.

~~~powershell
Set-Location ([Environment]::GetFolderPath("Desktop"))
git clone --branch main https://github.com/Sujan-93/nemotron-chat.git nemotron-v75
Set-Location .\nemotron-v75
git status
~~~

## 2. Extract and verify

The ZIP has package.json, api, lib and public at its root. It contains no secrets, dependencies or Git history. If the file is in Downloads, extract it directly into your chosen project root.

~~~powershell
Expand-Archive -LiteralPath "$HOME\Downloads\Nemotron-V7.5-Release.zip" -DestinationPath . -Force
~~~

Use Node 24. V7.4 dependencies are unchanged. On a fresh clone or if a package such as @types/node is missing, run the following. It reinstalls node_modules from the lockfile and requires registry access.

~~~powershell
npm ci --include=optional
~~~

Run the offline checks.

~~~powershell
npm run verify
$LASTEXITCODE
npm run compare -- --challenge
~~~

Expect 130 passing Node tests, 82 regression checks and exit code 0. Simulated provider failures are intentional. The last command prints the test prompt followed by its rubric. It uses no quota. Only send the prompt when testing a model. See RELEASE.md for the live option.

## 3. Stage and check

These commands cover the V7.4 to V7.5 changes. Inspect git status for unrelated changes and any earlier upgrades missing from your clone.

~~~powershell
git status --short
git add -- RELEASE.md UPGRADE.md BACKGROUND-UPGRADE.md VALIDATION.log
git add -- api/chat.js api/quality.mjs lib/verification.mjs lib/tasks.mjs lib/threshold.mjs
git add -- tests/chat-handler.test.mjs tests/compare.mjs tests/five-challenges.txt tests/release-regression.mjs tests/tasks.test.mjs
git --no-pager diff --cached --stat
git diff --cached --check
~~~

If the clone is still on V7.3, also inspect and stage the earlier V7.4 files.

~~~powershell
git add -- .gitignore package.json lib/study.mjs public/app.js public/index.html tests/client.test.mjs tests/compare.test.mjs tests/verification.test.mjs
git status --short
git --no-pager diff --cached --stat
git diff --cached --check
~~~

For any other baseline, verify all intended files are staged. Exclude local credentials and unrelated upgrade folders. After reviewing the changes on main, deploy using your normal process.

~~~powershell
git commit -m "Upgrade Nemotron Desk to V7.5 with multipart answer checks"
git push origin main
~~~

If the push is rejected, inspect incoming commits and resolve conflicts before retrying. Avoid force pushing. Vercel must be connected to this repository and branch for pushes to trigger a deployment.

## 4. Confirm the deployment

Open /api/chat on your deployed site. Look for "release" with value "7.5". Start a new temporary chat in Maximum intelligence with web and memory off. Paste the contents of tests/five-challenges.txt. Score the new response using the local rubric. A fresh prompt with different numbers helps check whether the improvement generalizes.

There is no database migration or extra key for this upgrade. Preserve your existing Vercel environment settings. Keep credentials out of chat, the ZIP and Git.
