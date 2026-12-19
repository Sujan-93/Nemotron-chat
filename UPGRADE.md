# Install Nemotron Desk V7.7.1 on Windows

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
git clone --branch main https://github.com/Sujan-93/nemotron-chat.git nemotron-v771
Set-Location .\nemotron-v771
git status
~~~

If you already use a clone, check that you are on main and have saved any edits. Run this before extraction to catch incoming changes.

~~~powershell
git pull --ff-only origin main
~~~

If this fails, check the branch history before replacing any files.

## 2. Extract and verify

The ZIP has package.json, api, lib and public at its root. It contains no secrets, dependencies or Git history. If the file is in Downloads, extract it directly into your chosen project root.

~~~powershell
Expand-Archive -LiteralPath "$HOME\Downloads\Nemotron-V7.7.1-Release.zip" -DestinationPath . -Force
~~~

Use Node 24. V7.7 dependencies are unchanged. On a fresh clone or if a package such as @types/node is missing, run the following. It reinstalls node_modules from the lockfile and requires registry access.

~~~powershell
npm ci --include=optional
~~~

Run the offline checks.

~~~powershell
npm run verify
$LASTEXITCODE
npm run compare -- --challenge
~~~

Expect 199 passing Node tests, 82 regression checks and exit code 0. Simulated provider failures are intentional. The last command prints the test prompt followed by its rubric. It uses no quota. Only send the prompt when testing a model. See RELEASE.md for the live option.

## 3. Stage and check

These paths cover the changes from V7.3 through V7.7. Review local changes and stage only the release files you intend to deploy.

~~~powershell
git status --short
git add -- .gitignore package.json RELEASE.md UPGRADE.md BACKGROUND-UPGRADE.md VALIDATION.log
git add -- api/chat.js api/quality.mjs lib/providers.mjs lib/recovery.mjs lib/verification.mjs lib/tasks.mjs lib/threshold.mjs lib/study.mjs
git add -- public/style.css public/release.css public/workspace.css public/workspace.js public/controls.js
git add -- public/app.js public/index.html public/attach.js public/transfer.js public/docs.js public/reference.js public/desk.css public/manifest.webmanifest public/nd-icon.svg public/vendor/jszip.min.js public/vendor/NOTICES.txt
git add -- tests/intent.test.mjs tests/interaction-browser.js
git add -- tests/browser-offline.py tests/chat-handler.test.mjs tests/client.test.mjs tests/clipboard-browser.js tests/transfer.test.mjs tests/verify-source.mjs
git add -- tests/compare.mjs tests/compare.test.mjs tests/five-challenges.txt tests/release-regression.mjs tests/tasks.test.mjs tests/verification.test.mjs
git --no-pager diff --cached --stat
git diff --cached --check
~~~

For any other baseline, verify all intended files are staged. Exclude local credentials and unrelated upgrade folders. After reviewing the changes on main, deploy using your normal process.

~~~powershell
git commit -m "Recover from interrupted model requests in Nemotron Desk V7.7.1"
git push origin main
~~~

If the push is rejected, inspect incoming commits and resolve conflicts before retrying. Avoid force pushing. Vercel must be connected to this repository and branch for pushes to trigger a deployment.

## 4. Confirm the deployment

Open /api/chat on the deployed site and look for release 7.7.1. Check that the expected database and provider configuration flags are true.

Select the model name beside the microphone to open chat settings. Select **Test connection**. It uses a small temporary chat request and consumes quota. Try Auto first and the selected model next. Use RELEASE.md for status-specific troubleshooting. Start with Auto, Instant and Deep thinking off in a fresh temporary chat. Keep Web off for the self-contained benchmark. Send one challenge first. If that works, try the full prompt and then Maximum. Compare time to first visible text, completeness and the actual model shown. Test pasting one photo and one document.

If a text request fails without an answer, choose **Retry in Instant** to send that turn once with lighter settings. Maximum uses Auto for this attempt. A named model stays selected. The app keeps your usual settings for the next message. Check the provider status and the Model failure entry in the Vercel logs if even a short test repeatedly fails. Share only the status, model, stage, elapsedMs and any transport code when requesting help. Keep credentials private.

No database migration or additional key is required for an existing configured V7.7 deployment. Keep your real environment files and Git history outside the ZIP. Existing environment values must be set on the Vercel project and its production environment.


## 5. Check the updated controls

Press Ctrl+K to search existing chats. Press Ctrl+Shift+O to open a new one. Type / in an empty message box for quick actions. Use the dotted clock at the top for a temporary conversation. The model label below a completed answer expands to show its identifier and any available review details.

For an offline reasoning comparison, start a fresh temporary chat, choose Maximum intelligence, turn on deep thinking, and turn off web access. Maximum can share the question with multiple configured providers and use more quota. Keep each comparison prompt identical. Evaluate the answer separately from response time.

The packaged browser checks are optional. With Python, Playwright, Pillow and a local Chromium browser already installed, run the command below. Set the CHROMIUM_PATH environment variable to a browser executable if needed. These checks use simulated responses and temporary storage.

~~~powershell
python tests/browser-offline.py
~~~
