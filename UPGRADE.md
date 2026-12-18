# Install Nemotron Desk V7.6 on Windows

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
git clone --branch main https://github.com/Sujan-93/nemotron-chat.git nemotron-v76
Set-Location .\nemotron-v76
git status
~~~

## 2. Extract and verify

The ZIP has package.json, api, lib and public at its root. It contains no secrets, dependencies or Git history. If the file is in Downloads, extract it directly into your chosen project root.

~~~powershell
Expand-Archive -LiteralPath "$HOME\Downloads\Nemotron-V7.6-Release.zip" -DestinationPath . -Force
~~~

Use Node 24. V7.5 dependencies are unchanged. On a fresh clone or if a package such as @types/node is missing, run the following. It reinstalls node_modules from the lockfile and requires registry access.

~~~powershell
npm ci --include=optional
~~~

Run the offline checks.

~~~powershell
npm run verify
$LASTEXITCODE
npm run compare -- --challenge
~~~

Expect 168 passing Node tests, 82 regression checks and exit code 0. Simulated provider failures are intentional. The last command prints the test prompt followed by its rubric. It uses no quota. Only send the prompt when testing a model. See RELEASE.md for the live option.

## 3. Stage and check

These paths cover the changes from V7.3, V7.4 and V7.5. Review local changes and stage only the release files you intend to deploy.

~~~powershell
git status --short
git add -- .gitignore package.json RELEASE.md UPGRADE.md BACKGROUND-UPGRADE.md VALIDATION.log
git add -- api/chat.js api/quality.mjs lib/providers.mjs lib/recovery.mjs lib/verification.mjs lib/tasks.mjs lib/threshold.mjs lib/study.mjs
git add -- public/app.js public/index.html public/attach.js public/transfer.js public/docs.js public/reference.js public/desk.css public/manifest.webmanifest public/nd-icon.svg public/vendor/jszip.min.js public/vendor/NOTICES.txt
git add -- tests/browser-offline.py tests/chat-handler.test.mjs tests/client.test.mjs tests/clipboard-browser.js tests/transfer.test.mjs tests/verify-source.mjs
git add -- tests/compare.mjs tests/compare.test.mjs tests/five-challenges.txt tests/release-regression.mjs tests/tasks.test.mjs tests/verification.test.mjs
git --no-pager diff --cached --stat
git diff --cached --check
~~~

For any other baseline, verify all intended files are staged. Exclude local credentials and unrelated upgrade folders. After reviewing the changes on main, deploy using your normal process.

~~~powershell
git commit -m "Upgrade Nemotron Desk to V7.6 with provider recovery and clipboard support"
git push origin main
~~~

If the push is rejected, inspect incoming commits and resolve conflicts before retrying. Avoid force pushing. Vercel must be connected to this repository and branch for pushes to trigger a deployment.

## 4. Confirm the deployment

Open /api/chat on the deployed site and look for release 7.6. Check that the expected database and provider configuration flags are true.

Open chat settings and select **Test connection**. It uses a small temporary chat request and consumes quota. Try Auto first and the selected model next. Use RELEASE.md for status-specific troubleshooting. Test pasting one photo and one document. Then try Maximum for the longer reasoning exercise in tests/five-challenges.txt. Review the result and timing separately.

No database migration or additional key is required for an existing configured V7.5 deployment. Keep your real environment files and Git history outside the ZIP. Existing environment values must be set on the Vercel project and its production environment.
