# Nemotron Desk V7.1 — alignment and image-quality release

This is a clean source overlay of the uploaded project, not a new database or a new Git repository. It preserves the existing service configuration. No new npm packages are required. The API IDs in the project are unchanged; live availability of the configured models is not established by local tests.

## Install on Windows

1. Back up or commit your current working changes. If the working tree is clean, synchronise with `git pull --ff-only origin main`. Do not force push.
2. Extract the ZIP directly into `C:\Users\sujan\OneDrive\Desktop\nemotron-vercel` (the directory with package.json), replacing files. The ZIP contains no .env, .git, .vercel or node_modules. Do not delete your existing local .env or change database URLs as part of extraction.
3. If dependencies are missing, run `npm ci`. Optional independent verification: `npm test` (local tests, no live calls). `npm run dev` invokes Vercel CLI; it may require installation, login and a linked project.
4. Review `git status` and `git diff --stat`. Stage only the project paths listed below; avoid `git add .` if old upgrade directories are present.

```powershell
git add api lib public db sandbox tests package.json package-lock.json vercel.json RELEASE.md VALIDATION.log
git commit -m "Release V7.1 refined layout and image quality"
git push origin main
```

5. In Vercel, check that the deployment is Ready. Use Auto for everyday questions, manual selection for a locked final model, and Maximum intelligence for deliberate multi-model work. If the deployment is private, retain its existing access secret. Do not copy credentials into tracked files.

## Configuration and migration

Existing environment variables remain in use: NVIDIA_API_KEY, GEMINI_API_KEY (or GOOGLE_API_KEY), TAVILY_API_KEY, DATABASE_URL (or POSTGRES_URL), CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. Optional existing Python sandbox, access gate, cron and embeddings settings remain supported. APP_ALLOWED_ORIGIN may be set to one trusted origin for a separate frontend; the normal same-origin deployment does not need it. The chat schema automatically adds a nullable messages.model column when the chat storage endpoint initializes. This migration has not been executed against your real database. Back up production data before deployments.

## Changes

- Compact two-row composer; model/mode/memory/temporary settings grouped in one menu; existing microphone, image controls, research statuses and workspace preserved.
- Routine request routing avoids a classifier and unnecessary web search. Manual final model lock is retained; Auto can switch configured providers. Ordinary responses stream immediately. Explicit research and deep collaboration remain bounded, more expensive paths.
- Exact-format contract repair, academic evidence checks and supported deterministic calculations retained; structured instruction warnings are separate from answer text. Format checks do not prove all natural-language constraints are met.
- Real model labels saved with messages; fewer redundant storage operations; bounded database timeouts; safe offline text fallback. PPTX constructor reference repaired. Jobs and comparison endpoints use configured Gemini/NVIDIA adapters as well.
- Release tests cover actual JavaScript logic, mocked requests, a real local PPTX export with mocked storage, and offline browser interactions. See VALIDATION.log for output.

## Test scope

`npm test` runs Node tests and the release regression harness. `tests/browser-offline.py` is an optional separate fixture requiring Python Playwright and Pillow and a Chromium installation; set CHROMIUM_PATH if needed. It renders the actual frontend with simulated API/storage/microphone and no CDN scripts. It does not measure live provider latency or production quality. PDF/DOCX/XLSX browser exporters still depend on their existing CDN libraries, and are not end-to-end tested in this environment. Real PostgreSQL operations, Vercel deployment, provider quotas/availability, live image synthesis, Safari speech recognition, deployed sandbox, background job leasing and security penetration testing remain unverified. No guarantee of perfect accuracy or instruction compliance is made.

## Security note

The original uploaded archive contained a .env file and Git history. Neither is included in this release. Treat credentials in that archive as potentially exposed: rotate applicable provider keys/passwords, update the corresponding Vercel and local settings, and revoke old credentials. Ensure secrets are ignored and are not already tracked. Do not upload .env or .git in future project archives.

## V7.1 additions

- Chat content and composer share one horizontal rail. Toolbar controls have consistent dimensions, a visible send button, and responsive alignment. Mobile quick actions sit above the compact composer; all settings remain in the existing menu.
- Image quality in Chat settings: High (default, FLUX.2 Klein 9B), Fast (Klein 4B) and Studio (FLUX.2 Dev, 25 steps). Existing Cloudflare credentials are used; Studio and larger images consume significantly more quota and can incur charges depending on the account plan. No hidden quality downgrade or automatic paid retry.
- High/Studio default longest side 1536 pixels, Fast 1024. Explicit WxH dimensions in the documented 256–1920 range and requested aspect ratios are passed through or rounded to supported 16-pixel increments for inferred sizes. Native 4K is not supported. The image card displays actual decoded dimensions. Explicit unsupported dimensions are rejected before a provider call.
- Image edits retain original user prompt, send up to four reference images, and request preservation of unspecified details. Reference images must remain smaller than 512×512 because of provider requirements; exact identity, text spelling, visual adherence and quality cannot be guaranteed. Downloads preserve returned bytes rather than recompressing the output.
- Image requests send only the latest image prompt and attachments, avoiding repeated transmission of old images and avoiding language model/web calls. Output size is bounded to 4 MB; provider size differences are reported. Model name is saved with persistent image responses. The real database migration and image-generation service have not been tested live.
- Validation: Node suite, release regression harness and offline Chromium checks at seven viewport sizes, including a short keyboard-like viewport. Visual previews are browser renders; image results in tests are synthetic fixtures, not generated by FLUX.

Provider references: https://developers.cloudflare.com/changelog/post/2026-01-28-flux-2-klein-9b-workers-ai/ ; https://developers.cloudflare.com/changelog/post/2025-11-25-flux-2-dev-workers-ai/ ; https://developers.cloudflare.com/workers-ai/platform/pricing/ .
