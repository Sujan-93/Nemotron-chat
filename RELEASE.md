# Nemotron Desk V7.5

This release improves how the app handles difficult text requests using the models already configured. It keeps V7.4 provider IDs, the database schema, the dependency lockfile and the existing settings menu. No Anthropic key is needed to run the app. Start with UPGRADE.md on Windows.

## Which setting to use

| Setting | How it works | When to use it |
| --- | --- | --- |
| Auto | Routine questions can stream in one call. For selected technical questions the app requests deeper reasoning and a second review, preferring another model on the answering provider. | Daily use, explanations, most coding |
| Maximum intelligence | For eligible text requests, models can work on a solution and on counterexamples in parallel. A separate model reviews the answer when available. | Hard proofs, debugging, exam material and tradeoffs |
| A named model | The selected model handles drafting, reviews and rewrites. A failed text request cannot silently switch the author. | Comparing models or limiting text processing to one model |
| Instant | Skips additional general reasoning and review. File, evidence and output checks can still apply. | Short, time-sensitive questions |

Maximum and multi-model modes may send your conversation and relevant context to configured NVIDIA and Google services. Additional calls consume quota and can increase latency. Auto can switch providers before the first content arrives. For a named model with no native vision support, a separate service may still describe a photo. Image generation, editing, jobs and the Workspace comparison keep their existing providers. Use a named text model to restrict text review to that model.

## What changed in V7.5

- The app groups consecutively numbered challenges, questions, tasks, exercises, problems and parts. It keeps the details with each question and treats final formatting instructions separately. Checking calculations on self-contained questions no longer triggers an academic search just because the prompt mentions verification or forbids invented citations.
- The author receives compact checks for relevant questions. They can include the range of optimal first probes and an example trace for a classic two-device threshold problem, as well as an independent count for small explicit integer pair examples. Contributing models work without these hints. The reviewer sees the checks and the answer without the contributors’ drafts.
- The reviewer checks the requested number of main headings, order, empty answers, word limits, the C entry point for a complete program, some signed arithmetic claims and unjustified claims about missing survey information. For a partially improved multipart response, one additional repair attempt is allowed if the time budget permits. A revision still needs to pass a fresh review.
- The interface, image providers, database schema and model choices stay the same. This update changes how the app uses the configured models. It does not train them.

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

See VALIDATION.log for the offline test record. No live inference, paid comparison, provider availability, deployed database, real-device or visual layout result was established. The compiler and browser on another device may behave differently.
