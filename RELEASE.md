# Nemotron Desk V7.2 — polished adaptive release

A full source overlay of V7.1 plus the V7.1.1 image error-handling fix. The existing model IDs, credentials, database schema and package dependencies are unchanged. No environment variables are included. This release is locally validated, not a guarantee of live accuracy, provider availability, image quality or perfect instruction adherence.

## Install on Windows

Extract the archive into your existing `C:\Users\sujan\OneDrive\Desktop\nemotron-vercel` directory (the folder containing package.json). Replace existing files; keep your local `.env`, Git repository and dependencies. If your local branch is behind GitHub, first back up local changes and synchronise cleanly using `git pull --ff-only origin main` before extracting. Never force push.

Run each line separately in PowerShell:

```powershell
git status
git add api lib public db sandbox tests package.json package-lock.json vercel.json RELEASE.md UPGRADE.md VALIDATION.log
git commit -m "Release V7.2 polished interface and adaptive reliability"
git push origin main
```

No new npm packages are required. If dependencies are missing, use `npm ci`. To reproduce local Node and regression checks, run `npm test`. The optional offline Chromium fixture is `python tests/browser-offline.py` (requires Playwright, Pillow and Chromium; set CHROMIUM_PATH if necessary). Check Vercel's deployment status. Use Auto for everyday chat, a named model for strict final-model selection, and Maximum intelligence for deliberate collaboration. Web enabled permits search, not mandatory search on every request.

## What's new

- A compact two-row composer, consistent content rail, icon-only copy/read/edit/rate/pin/delete/image and document actions. Every icon has an accessible name and tooltip. Copy shows a checkmark, and read-aloud can be stopped from its icon. Starting the microphone stops read-aloud. Model identity remains visible.
- Mobile and desktop layout tests include 320–1440px viewports, short keyboard-like height, longest model label, growing input and toolbar bounds. Image cards follow new output when the reader is already at the bottom; the user can scroll up without being forcibly returned.
- SSE parsing supports arbitrary UTF-8 byte chunks, CRLF, LF, bare CR, comments and multiline data. Events are size bounded. Large image markers aren't repeatedly parsed as Markdown. Rendering is throttled and detached chat messages are not repeatedly repainted. An incomplete stream does not masquerade as a completed reply; initial request failures restore the draft.
- Temporary chats no longer wait on unrelated chat-storage tasks. Stale shorter sync responses no longer overwrite a longer local conversation. Actual model metadata participates in refresh comparison.
- Direct rewrite, translation and proofread requests skip automatic web/academic overhead unless research is explicitly requested. Manual model lock and Auto fallback are retained. The first-token clock starts after vision preparation; an idle-response guard continues to protect against stalled streams. Provider early-stop conditions are labelled incomplete. A model that has timed out during the same request is deprioritized for automatic routing.
- Existing academic evidence-first pipeline, primary-source hints, mathematical checks and format repair are retained. Explicit single-task contracts now include list-item counts, sentence counts and Markdown table body-row/comparison-parameter counts in addition to previous word/paragraph/exclusion checks. These are bounded heuristics, not general guarantees of semantic compliance.
- Image Studio retains FLUX High (Klein 9B), Fast (Klein 4B) and Studio (Dev) quality levels, original prompt and reference-editing flow. V7.1.1 structured provider errors and bounded compatible-size recovery are retained. Explicit sizes are never silently reduced. Scene clock times are distinguished from aspect ratios where the wording indicates time; seed bounds are validated. Image downloads preserve original bytes.
- File reader, quality checker and exporter share one in-flight CDN library load, with a retry path after failures. Document Preview/Download/Quality Check share a per-card export build, and PDF preview releases its PDF document. Existing Markdown/PDF/Word/Excel/PPTX support remains. Native Office fidelity is not guaranteed.

## Validation executed

See `VALIDATION.log` for raw output from the final source snapshot. 21 Node tests passed, 75 `OK` regression-check lines passed, 20 offline Chromium `PASS` lines passed (7 viewport sizes), and 34 JavaScript/inline-script syntax checks passed. These counts include overlapping coverage; they are not 150 independent live benchmarks. Real local exports checked include a three-slide PPTX package, Markdown download and byte-exact synthetic PNG download. Provider, storage, speech, clipboard and CDN load events in the relevant tests were simulated. The previous release's test fixtures are preserved, with new regression tests for routing, streaming, image parameters and strict formats.

## Remaining limitations

No live NVIDIA, Gemini, Tavily, Cloudflare, production PostgreSQL or Vercel calls were made. Provider model IDs and options are inherited from the existing project; live access and quota must be confirmed on the deployment. Real Safari microphone/speech, CDN loading, full PDF/DOCX/XLSX exports, production load, accessibility on real devices, job leasing, sandbox and security penetration testing were not independently certified. Actual image synthesis was not measured, and exact subject identity, visual composition or lettering cannot be guaranteed. There is no native 4K generation. Existing reference-image limits, image quota, and 270-second chat request deadline remain. Studio may cost more credits. There is no silent fallback to a different image-quality model.

The original project archive contained `.env` and Git history. Neither is included. Rotate any credentials exposed in that archive and keep them out of source control. Retain your deployment access secret and database backup. Existing optional settings remain supported, including GEMINI_API_KEY or GOOGLE_API_KEY, NVIDIA_API_KEY, TAVILY_API_KEY, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, DATABASE_URL or POSTGRES_URL and APP_ALLOWED_ORIGIN.
