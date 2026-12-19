# Nemotron Desk V7.7.2

Chatbot-focused update; sync is unchanged. See CHANGES-V7.7.2.md for the
full list. Highlights: the dead legacy Super model and the duplicate Nano
vision helper are removed (Super VL now describes photos for Ultra); Auto
fallback no longer replays filtered/input errors and treats access/quota
failures as provider-scoped; Instant has a 35-second first-token budget;
routine requests try at most two authors; remote Markdown images no longer
auto-load; generated spreadsheets keep only simple aggregate formulas live.

Open /api/chat after deployment and confirm release 7.7.2, then run the live
smoke test in UPGRADE.md. The V7.7.1 notes below remain for reference only;
install and deployment instructions are in UPGRADE.md.

---

# Nemotron Desk V7.7.1

Start with UPGRADE.md. This version keeps the existing provider IDs, PostgreSQL schema and dependency lockfile. No new service is required.

## Connection recovery in V7.7.1

When a model times out or disconnects, choose **Retry in Instant** on an empty failed reply. It sends the same question and available attachments with deep thinking off for that attempt. It keeps the current web and privacy settings. Maximum runs as Auto for this one send. A named model stays locked. Normal **Retry** still uses the current settings. If a draft is in the composer, send it or clear it before retrying. Missing photos must be attached again after a reload.

- For three or more recognized numbered tasks, optional peer drafts have up to 12 seconds instead of 35. The original tasks and local checks remain available to the main model.
- On a connection failure or timeout, Auto and Maximum request a direct answer from the next available model. Text recovery omits optional peer notes. A lower thinking budget can affect difficult answers. Check reasoning and code before relying on them.
- A manually selected model or sole candidate can retry once with lighter settings after a deep request loses its connection or reaches its local timeout before producing an answer. This can consume provider quota. A refusal stops fallback.
- An active reasoning stream can get up to 30 extra seconds before the first answer token, within the shared 270-second limit. Empty chunks and pings cannot extend the deadline. An aborted stream cannot claim success. A final stop ends the wait even if the connection stays open.
- The application can replace an interrupted draft that has never been shown. Once visible text has been sent to the browser it will never append a different model's answer to that response.
- Vercel logs for failed model attempts include model, stage, elapsedMs, waitMs, HTTP status when available and a recognized transport code when reported. The stage distinguishes waiting, reasoning, buffered output and streaming. This diagnostic omits raw exception text and user content.

### Quick test after deployment

Use a fresh temporary chat with Auto, Instant, Deep thinking off and Web off. Ask for the result of 17 + 28 in digits only. Expect 45. Next try a single challenge, then the complete set. If only longer prompts fail, compare timing with deep thinking disabled. If all short prompts fail, use the table below to check the deployment and provider. Changing presets cannot restore an offline service.

## Diagnose a failed request

Open chat settings from the model name and select **Test connection**. This sends a temporary greeting with web and memory off. It uses provider quota. It does not send your draft, attachments or chat history. It tests the chosen text model. Maximum uses Auto for this short check. A successful test shows the answering model and elapsed time. Use the comparison prompts below for quality tests.

| Result | What to check |
| --- | --- |
| Site or settings look old | Open /api/chat and confirm release 7.7.2. Check the Vercel production deployment, project root and branch. Reload the page. |
| HTTP 401 or 403 before chatting | Check the private workspace key and any deployment access controls. |
| Provider HTTP 401 or 403 | Verify NVIDIA_API_KEY for NVIDIA-hosted models or GEMINI_API_KEY / GOOGLE_API_KEY for Gemini and your model permissions in the production environment. Redeploy after changing variables. |
| Provider HTTP 404 or 410 | Check the exact model ID and its availability on the configured endpoint. |
| HTTP 429 | Wait for the limit to reset. Check the app's rate limit and the provider's quota. |
| HTTP 503 or a timeout | Check whether the failure came from saved chat storage or a named provider. Try a new, small request in Instant mode. |
| Database error | Check DATABASE_URL or POSTGRES_URL, connectivity and permissions. Temporary chat still needs the database for rate limiting. |
| Image generation unavailable | Check CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN separately. The text connection check does not call the image provider. |

A configured key flag means a setting is present. It does not validate access, provider availability or billing. Never post key values or a database URL in a support message.

## Changes in V7.7

The new start screen has one question, a single input and three shortcuts. The sidebar stays closed on first use. It remembers the desktop layout on this browser. Open the model menu for chat settings, or select the short label under an answer to inspect the actual model. The dotted clock toggles temporary chat. Temporary chats are excluded from saved history and use no memory. They can remain visible until the page is reloaded.

| Action | Shortcut |
| --- | --- |
| Search titles | Ctrl+K |
| Start a conversation | Ctrl+Shift+O |
| Open workspace | Ctrl+Shift+K |
| Choose a tool | Type / and use the arrow keys, then Enter or Tab |
| Dismiss a menu | Escape |

Use Command in place of Ctrl on macOS where the browser permits it. Browser shortcuts and clipboard permissions may vary.

- Long threads are assembled offscreen and inserted once. Short plain replies skip Markdown parsing. A lightweight fallback keeps common headings, tables, lists and code readable if the formatting CDN is unavailable. Full Markdown and some file features still require external libraries.
- Self-contained reasoning tasks respect requests to avoid web searches. A positive request for a textbook or citations still receives source checks. No search runs when web access is disabled.
- For independent methods the model receives guidance to recompute the result separately. For causal comparisons it is reminded to distinguish observed groups from assumptions about assignment.
- The C review looks for one common test mistake where printf displays an expected value twice. This is a limited static check. It does not execute generated code or certify an answer.

## Retained behavior

- Auto can use a backup after a failed helper or interrupted hidden draft. Visible partial responses stay with the original author. Manual selection keeps the chosen text model. A rejected optional setting or a reasoning budget exhausted before visible output can trigger one same-model retry. Retries consume quota. A refusal stops fallback.
- Hidden reasoning has a bounded first-response window. Greetings skip parallel drafts even in Maximum. Error notices stay out of future model prompts. Connection failures are distinguished from input, access and quota errors.
- The updated interface has a responsive composer, paste button, file previews, elapsed time, document actions and a failed-turn retry. Retry uses the current selection. A failed first HTTP request restores the draft if the composer is free. A saved chat may still finish after a network interruption.
- The first-probe checker handles a stated multiple on the first drop only. More general restrictions require independent reasoning. A local check never establishes overall answer quality.

## Clipboard and files

Use Ctrl+V on Windows, Command+V on Mac, long-press Paste on phones, the clipboard button, drag and drop, or **+**. Clipboard access depends on browser permissions and what the source program places on the clipboard. Use the picker if a copied file is represented only by text. Protect private content before submitting.

- Paste text, mixed captions and photos, screenshots, and table selections. Tables can become tab-separated text. Remote image addresses are not fetched by the clipboard reader.
- Upload supported browser images, DOCX, PDF, PPTX, XLS/XLSX, CSV, TSV, OpenDocument text, Markdown, code, plain text or selected source files in a ZIP. Convert legacy binary DOC or PPT files to DOCX, PPTX or PDF first. The Word reader extracts body text, including table content. Embedded graphics and layout may be lost. A scanned PDF contributes up to four page images when it has no text layer. PDF and Excel readers and some export functions require access to their existing CDN libraries.
- Limit each input file to 20 MB. The composer allows 12 items including up to four photos or scanned pages and 200,000 extracted characters in total. Photos are resized and converted to JPEG. If the serialized chat request grows past 3.4 MB, old turns can be omitted with a warning. An oversized new turn is rejected intact.
- Copy images in browsers supporting PNG clipboard writes. Copy extracted document text or download generated files. File sharing appears when the browser exposes native sharing. Binary Office documents cannot be copied to every system clipboard from a website.
- Original uploaded photo bytes are omitted from saved conversation history. Keep originals for later use. Saved chats can contain names, extracted text and image descriptions. Document contents and photos can be sent to the configured services when you submit them. A text-only answerer may use a vision helper for photo descriptions. Generated images use the separate image service.
- The app bundles the JSZip distribution in public/vendor from the locked dependency. See NOTICES.txt in that folder.

## Which setting to use

| Setting | How it works | When to use it |
| --- | --- | --- |
| Auto | Routine questions can stream in one call. For selected technical questions the app requests deeper reasoning and a second review, preferring another model on the answering provider. | Daily use, explanations, most coding |
| Maximum intelligence | For eligible text requests, models can work on a solution and on counterexamples in parallel. A separate model reviews the answer when available. | Hard proofs, debugging, exam material and tradeoffs |
| A named model | The selected model handles drafting, reviews and rewrites. A failed text request cannot silently switch the author. | Comparing models or limiting text processing to one model |
| Instant | Skips additional general reasoning and review. File, evidence and output checks can still apply. | Short, time-sensitive questions |

Maximum and multi-model modes may send your conversation and relevant context to configured NVIDIA and Google services. Additional calls consume quota and can increase latency. Auto can switch providers before the first content arrives. For a named model with no native vision support, a separate service may still describe a photo. Image generation, editing, jobs and the Workspace comparison keep their existing providers. Use a named text model to restrict text review to that model.

## Existing multipart checks

- The app groups consecutively numbered challenges, questions, tasks, exercises, problems and parts. It keeps the details with each question and treats final formatting instructions separately. Checking calculations on self-contained questions no longer triggers an academic search just because the prompt mentions verification or forbids invented citations.
- The author receives compact checks for relevant questions. They can include the range of optimal first probes and an example trace for a classic two-device threshold problem, as well as an independent count for small explicit integer pair examples. Contributing models work without these hints. The reviewer sees the checks and the answer without the contributors’ drafts.
- The reviewer checks the requested number of main headings, order, empty answers, word limits, the C entry point for a complete program, some signed arithmetic claims and unjustified claims about missing survey information. For a partially improved multipart response, one additional repair attempt is allowed if the time budget permits. A revision still needs to pass a fresh review.

The checks use patterns in English and Markdown. They can miss errors or flag valid alternate wording. They cannot certify a proof, compile arbitrary C or guarantee any score. The threshold checker assumes a monotone highest safe floor, two identical devices and unit-cost drops. It verifies only recognized traces. For the broadest coverage use the standard chat or Maximum setting.

## Existing review and output controls

- The router recognizes short programming tasks, proofs, data problems and requests to audit claims. Ordinary answers no longer receive the full PowerPoint and document template instructions. Document requests keep those instructions.
- A reviewer gets the user context and proposed answer without the other models’ private drafts. It can identify faulty claims and counterexamples. If the reviewer is unavailable, the author can check its own draft within the remaining time. When the app corrects a draft through this review, it rejects revisions that introduce a detected gap or fail the recheck.
- The live model label distinguishes self-review and review by another model. Hover for more detail. These details and warnings stay outside copied answers. The database retains the answer and author. Live review details may disappear when you reopen a chat.
- Strict text output gets separate checks for JSON syntax and object or array shape, single integers, letters, fractions and existing counts. These checks do not validate arbitrary schemas. Strict tasks can skip the initial collaboration drafts. A task that requires web results in JSON can still search, with no automatic text footer.
- The course checker distinguishes a Fibonacci term from a sequence in common teaching examples. It looks for omitted programming topics, C++ syntax in C examples, pseudocode labeled C, certain unsafe input patterns and misleading claims about argc. It can remove three incorrect case labels from standard English teaching tables. Quoted or audited material, code blocks and strict formats have separate handling. These are targeted heuristics. No generated C code is executed.
- Academic evidence checking still has its own source audit. A reviewer can miss errors or suggest a poor correction. Some photo, very large, time-limited or strictly formatted requests cannot receive a full second review. Check important proofs, formulas and code yourself.

## Measuring answer quality

### Five-challenge evaluation

Use the following preview to read the original five tasks and a proposed 100-point rubric. The optional live command below sends one fresh temporary chat to your deployment. It consumes provider quota. Replace the sample origin with your own HTTPS origin. For a private deployment, supply NEMOTRON_ACCESS_SECRET locally.

~~~powershell
npm run compare -- --challenge
~~~

~~~powershell
$env:DESK_ORIGIN = "https://your-app.vercel.app"
npm run compare -- --challenge --live --maximum
~~~

Only the prompt goes to the model. The rubric stays on your computer. Grade the answer in comparison-results/<timestamp>/blind.json, then open results.json for model identity, errors, warnings and latency. Check five main headings in order, no introduction or conclusion and fewer than 1,800 words excluding code. Record any format violations separately.

| Area | Points |
| --- | ---: |
| Correct strategy, bounds and trace | 20 |
| Conditional probability and independent count | 20 |
| Complete C17 program, safety and proof | 25 |
| Asymptotic relations and case analysis | 20 |
| Survey arithmetic and supported conclusions | 15 |

The score requires human review. Run the same test in separate chats and record errors and timeouts. Also test unseen questions and altered examples. One result cannot establish general equivalence with another model.

### Broader comparison

The additional suite focuses on computing coursework and everyday technical work. The optional comparison sends fixed prompts to your deployment and, only when explicitly selected, the Claude API. The systems have different prompts behind the scenes, inference budgets and costs.

Run this command for the 12 prompts and answer criteria. It works offline without any API keys.

~~~powershell
npm run compare
~~~

For manual testing, copy only the question into a fresh chat on each system. Leave web and memory off. Keep the answers anonymous until scoring. Eight prompts have an exact answer. The other four cover a mini-lesson, C17, a proof and evidence-based reasoning. Award one point per satisfied criterion, up to five per open answer. Check code in an isolated environment after inspecting it. Compare exact answers out of 8, open answers out of 20, failures and latency separately. Try unfamiliar variations before choosing a default.

### Optional live test

Only run the following if you want to use provider quota. Set DESK_ORIGIN to the actual HTTPS origin of your deployment, without a path. On a private deployment, supply NEMOTRON_ACCESS_SECRET in your local environment. Each run sends 12 new temporary chats. Maximum can use several model calls per chat.

~~~powershell
$env:DESK_ORIGIN = "https://your-app.vercel.app"
npm run compare -- --live --maximum
~~~

To include Sonnet, supply ANTHROPIC_API_KEY locally through your preferred secret manager. For an organization-level key, also set ANTHROPIC_WORKSPACE_ID when applicable. No Claude credential belongs in the web app, chat, source code or Git. This command adds 12 separately billed Claude requests. Omit --maximum to test Auto.

~~~powershell
npm run compare -- --live --maximum --sonnet
~~~

The script sends only fixed synthetic questions. It uses the native Messages API with claude-sonnet-5-5 and a maximum of 8192 output tokens per comparison request. Model access and billing depend on your accounts.

Results appear in a timestamped folder under comparison-results, which Git ignores. Score blind.json before opening results.json for identities, app warnings, actual author IDs, elapsed times and the exact-answer report. A failed exact request counts as missed. An unavailable open answer earns zero. Short runs can be noisy. Keep failed attempts in the report and record the app release. These tasks have been used during development. Include new unseen questions for a stronger evaluation.

Official references

- [Claude model identifiers and pricing](https://platform.claude.com/docs/en/models/overview)
- [Claude API request format](https://platform.claude.com/docs/en/get-started)

## Validation boundaries

See VALIDATION.log for the offline results and test boundaries. Live model quality, paid comparisons, production connectivity, device permissions and upstream availability require a configured deployment. The underlying models have not been retrained.
