# Nemotron Desk V7.7.3 — deterministic quality gates

Chatbot only; sync, database schema, provider IDs and environment variables
are unchanged. No new service or dependency is required.

## Why

A five-challenge evaluation exposed final-checking failures rather than a
lack of raw reasoning: a correct count was simplified to the wrong fraction,
an egg demonstration did not follow the stated strategy, and visible
recounting/self-correction remained in the submitted answer.

## Changes

- Added `lib/answer-checks.mjs`, a deterministic checker that parses complete
  numeric equalities with exact rational arithmetic. It catches false fraction
  reductions, percentages, sums and products while accepting correctly
  rounded decimals and abstaining on variable expressions.
- Strict/multipart answers are rejected for repair when they contain visible
  draft reconsideration, recounting or conflicting tight-complexity claims.
- Threshold demonstrations requested from the smallest optimal first floor are
  replayed against the decreasing-gap strategy; incorrect worst-case claims
  are flagged with the computed optimum.
- C answers are checked for bare `-2147483648` and PASS/FAIL test drivers
  whose `main` always returns success.
- `Maximum 1,800 words` is now recognised as a word limit, in addition to
  `under`, `at most` and `maximum of` phrasings.
- Multipart tasks (three or more numbered sections) in Auto now use deep
  thinking, Nemotron Ultra as author, two independent contributors, and two
  independent reviewers in parallel. Maximum retains its fuller team.
- Reviewers for multipart work may return up to twelve concrete issues and
  must recompute equalities, traces, headings and word counts.
- A repaired answer is accepted only if **every** local check passes and the
  fresh recheck is clean. Previously a revision could be accepted while plan
  issues such as headings or word count remained.
- Contributor drafts for multipart work get a 25-second budget instead of 12,
  with more output room, while remaining inside the existing request deadline.

## Limits

These gates remove specific, observed failure classes and make weak drafts
much more likely to be repaired. They do not guarantee 100/100 or general
parity with Claude Sonnet 5.5: the underlying models are stochastic, reviewers
can miss semantic errors, and live quality depends on provider availability
and latency. Measure parity with repeated blind runs of `tests/compare.mjs`
and additional held-out prompts, not one familiar evaluation.
