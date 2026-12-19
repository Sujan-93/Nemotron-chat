# Nemotron Desk V7.7.2 — chatbot improvements

Sync was intentionally left unchanged in this release. No database schema,
provider key, or environment variable changes are required.

## Model roster: smaller, role-based

The four selectable text models each keep a distinct role:

- Nemotron Super VL — fast general chat and native vision
- Nemotron Ultra — deep text reasoning
- Kimi K3.1 Pro — knowledge work, code and native vision
- Gemini 4 Hydrogen — independent cross-provider reviewer/fallback

Removed as unnecessary:

- Legacy Nemotron Super (non-VL), which returned HTTP 410 in production and
  was already excluded from routing but still present in candidate lists.
- The separate Nano vision helper. Super VL already provides native vision
  on the same NVIDIA key, so Ultra's photo descriptions now use Super VL
  (Gemini remains the backup).

## Faster, cheaper, more predictable chat

- **Fallback matrix.** Auto no longer replays deterministic rejections.
  Filtered, input-too-large and input-rejected errors stop immediately.
  Access (401/403) and quota (429) failures are provider-scoped: only a
  different provider may be tried next. Timeouts, disconnects, service
  errors, empty replies and model-unavailable errors still recover normally.
- **Routine budget.** Instant and fast/routine requests try at most two
  authors. Maximum keeps the full roster.
- **Less optional fan-out.** Auto with deep thinking uses one peer
  contributor instead of two. Maximum/research keep up to three.
- **Instant means instant.** First-token budget is 35 seconds in Instant,
  including for a manually selected model and the connection check. The
  browser connection check now gives up after 60 seconds instead of 150.
- **Slow-stream bound.** After visible output starts, silence tolerance is
  45 seconds in Auto, 60 for a manual model and 30 in Instant (was 60/90).
- **Structured refusals.** A provider `refusal` delta is treated as a
  refusal and stops fallback, like a content-filter finish reason.
- **Photos described once.** Only the most recent image-bearing turn is
  described for a text-only model, notes are appended once to both author
  and reviewer context, and a partial failure cannot duplicate them.
  Older photos are not re-described on every turn.

## Safer answers and exports

- Workspace evidence, earlier-chat summaries and web/academic evidence are
  angle-bracket escaped, so retrieved text cannot break out of its prompt
  evidence block with a closing tag.
- Remote Markdown images in answers no longer auto-load; data/blob images
  still display, and links get `rel="noopener noreferrer"`.
- Generated XLSX keeps only simple aggregate formulas live
  (SUM/AVERAGE/MIN/MAX/COUNT/PRODUCT over cell ranges). Other formula-like
  cells, including HYPERLINK/WEBSERVICE-style payloads, export as text.
  CSV cells are neutralised against spreadsheet formula injection.
- Document preview/download strips images/iframes/objects/forms, and
  generated HTML carries a restrictive Content-Security-Policy.

## Release hygiene

- Package version now matches the release (7.7.2); Node >= 20 is declared.
- Changed client assets are cache-busted as v=7.7.2.
- New `tests/recovery.test.mjs` covers the fallback matrix.

## Changed files from V7.7.1

api/chat.js, lib/models.mjs, lib/recovery.mjs, package.json,
package-lock.json, public/app.js, public/docs.js, public/index.html,
tests/chat-handler.test.mjs, tests/kimi.test.mjs,
tests/release-regression.mjs, tests/recovery.test.mjs (new),
RELEASE.md, UPGRADE.md, VALIDATION.log, CHANGES-V7.7.2.md (new).

Stage the whole extracted release (excluding secrets/local files) rather
than a subset, then verify the staged tree before deploying.
