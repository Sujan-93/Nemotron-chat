# Nemotron Desk V7.3

This is a full source overlay for V7.2. Extract it directly into the folder containing your package.json. See UPGRADE.md for the Windows steps. The application keeps the existing model identifiers, database schema, environment variables, dependency versions and compact interface.

## Answers and model selection

- Manual text selection now applies to research planning, evidence checks, drafting and correction. A provider failure leaves the selected model unchanged. Auto may switch before the answer begins. Maximum intelligence still allows multiple providers to see the supplied context and may consume more quota.
- Image generation and editing use the separate image service. A text-only selection can still use a vision helper to describe an attached photo. Background jobs and the comparison workspace have their own model settings.
- Ordinary questions can stream immediately with a single model call. The router now parses question boundaries once and avoids re-scanning the unmatched end of a long prompt. Server and browser code share the image request classifier.
- A missing final provider event marks a reply as incomplete. An empty or failed response cannot silently mix two answers. Output warnings stay separate from copyable text for strict output tasks.
- Manual requests with older context use a clipped history excerpt instead of a separate model call. Messages outside the current context can lose detail. Include any essential constraints in the latest message.

## Course material

Paste a syllabus with each unit heading on its own line. Try “Explain Unit I and II in detail” or “Check whether my notes are correct for Units I and II.” You can also attach the course outline or refer to one in recent chat history.

- The app distinguishes teaching from checking an existing answer. It handles numbered units, Roman numerals, ranges, selected follow-ups, short answers and common exclusions. It flags requested units absent from the supplied outline.
- Detailed requests include topic and depth checks. Programming questions receive additional guidance on asymptotic bounds, case analysis, recurrence versus sequence generation, C types, pointers and input validation. Topic checks use heuristics. A keyword match cannot establish correctness.
- With a recognized syllabus the default is to work from supplied material. Ask for citations or web search when you want external checking and enable Web. Attached files stay out of search queries. For pasted outlines, requested unit labels may be sent to search when references are requested. A syllabus specifies scope and does not prove factual claims.
- A detailed teaching request can use one review, one correction and one recheck within a time limit. The original answer is retained when a revision introduces detected gaps or its recheck fails. This can take longer and use more tokens. Instant mode skips this extra teaching review. Exact formatting, research and file generation use their own checks.

## Interface and images

- The layout and icon controls are retained. Optional Markdown libraries no longer block the local composer scripts. The client uses plain text if those libraries are unavailable. Conversation refresh avoids serializing both message histories to compare them.
- Read Aloud queues short sections of the answer on demand, including text after 15,000 characters. Stop cancels pending work. Speech, clipboard and microphone support depend on the device and browser.
- The image tool recognizes additional natural prompts and keeps common coding, table and transcription requests in chat. Use the image button to make the intent explicit. For a precise edit, attach a reference or use Edit on a generated image.
- High remains the default. Fast and Studio are optional. Explicit sizes must be within 256–1920 pixels on each axis. The output model may reject additional combinations. Wide and tall compositions preserve their ratio within the supported range. Reference sizes are limited to 511 pixels per side. A partial image response is rejected when a missing file ending is detected.
- The same image model can retry once at a compatible automatic size after an explicit size rejection. Requested dimensions are never silently reduced by the app. Native 4K, exact lettering, subject identity and composition are not guaranteed.

## What was checked

See VALIDATION.log for the local results. Run npm run verify for source checks and the offline suite. Run npm run bench:routing for the local routing microbenchmark. These commands do not need provider keys. The optional Python browser suite needs Playwright, Pillow and an installed Chromium browser. Live smoke and benchmark scripts can use provider credits and are separate.

The release tests simulate model APIs, image responses, database access, search and browser services. The test suite also opens a real server-generated PowerPoint package and inspects its slides. Local CPU timing excludes provider processing and network time. The browser layout suite could not run in this environment. The release has no fresh live provider, Vercel, database, visual layout or physical-device certification. Verify a staging deployment before relying on it.
