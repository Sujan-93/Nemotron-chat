# Updating Nemotron Desk on Windows

## 1. Protect your working copy

Use the folder containing package.json, api and public. Save any uncommitted edits and any local files you want to keep in a separate backup before replacing files. The ZIP excludes .env, Git history, node_modules and deployment settings.

Open PowerShell in the project folder and run each command as a complete line.

~~~powershell
Set-Location "C:\Users\sujan\OneDrive\Desktop\nemotron-vercel"
git status
git branch --show-current
~~~

If Git reports an active rebase or merge, finish resolving it before applying this release. If you are on main with a clean working tree and want to sync with GitHub before extracting, run the following.

~~~powershell
git pull --ff-only origin main
~~~

If the fast-forward fails, preserve both histories and reconcile the changes before replacing files. Do not force push.

## 2. Extract and test

Extract the ZIP directly into nemotron-vercel and replace matching files. The archive has no parent folder. Keep your existing .env and .git directory. Existing dependencies can be reused. For a clean install or missing dependencies run npm ci with internet access. That command replaces the local node_modules folder. Use Node 24 as tested.

~~~powershell
npm run verify
npm run bench:routing
git status --short
~~~

The verification should show 75 Node tests passing followed by 82 regression check lines. Simulated provider errors are intentional. The final process must exit successfully. PowerShell can show the exit code with the following command after verification.

~~~powershell
$LASTEXITCODE
~~~

A zero exit code indicates success. LF to CRLF warnings are informational. A line containing only filenames is not a PowerShell command.

## 3. Optional deployment

If your working folder is already on V7.2, the following commands stage the files changed in V7.3. Review the staged changes before committing. For older versions also review all other changes in git status. Keep secrets, local upgrade folders and local caches out of Git.

~~~powershell
git add -- api/chat.js api/quality.mjs lib/research.mjs lib/study.mjs
git add -- public/app.js public/index.html public/speech.js public/image-intent.js
git add -- tests/browser-offline.py tests/release-regression.mjs tests/chat-handler.test.mjs
git add -- tests/client.test.mjs tests/study-fixture.mjs tests/study-quality.test.mjs
git add -- tests/verify-source.mjs tests/routing-benchmark.mjs
git add -- package.json RELEASE.md UPGRADE.md BACKGROUND-UPGRADE.md VALIDATION.log
git diff --cached --stat
~~~

When the staged changes are correct and you are on main, use your usual deployment workflow.

~~~powershell
git commit -m "Update Nemotron Desk to V7.3"
git push origin main
~~~

If the push is rejected, inspect git status and the remote commits. Avoid destructive recovery commands. A Git push only triggers a deployment when Vercel is connected to that branch.

## 4. Check the deployed app

- Keep your existing environment variables. This project uses DATABASE_URL or POSTGRES_URL for workspace access and rate limits. Chat uses NVIDIA_API_KEY and/or GEMINI_API_KEY or GOOGLE_API_KEY. Web search uses TAVILY_API_KEY. Images use CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. Keep deployment secrets private.
- In a temporary chat select Gemini and ask a short question. Check the reported model. Try Auto separately.
- Ask for Units I and II from your syllabus and check the coverage against your textbook. Try an exact-length request.
- Generate an image, edit one feature and download it. Check the dimensions and the detail you wanted to preserve.
- Try the copy and audio controls on your phone and computer. Verify the model selector, the mobile keyboard and a saved chat after reloading.
- Only use provider tests when you intend to consume the associated quota.
