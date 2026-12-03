# Results index

Every result file made from now on records `provenance: { commit, dirty }` inside the file (see `lib/provenance.js`). The files below were made **before** that existed, so their commit links are **reconstructed from file timestamps** against the git log. No hashes were invented.

How to read the columns:
- **Last commit before the run** is the newest commit whose time was at or before the run's timestamp.
- **First commit after the run** is the next commit made. During this project the code was usually written and run first and committed afterward, so the code that produced a result is most likely the *first commit after*, but a run may also have used uncommitted edits. Treat it as "between these two commits," not as exact.
- Times are UTC from the file name (commit times are in the git log, US Central).

| File | Run (UTC) | Last commit before | First commit after | What it shows |
| --- | --- | --- | --- | --- |
| `live-lookup.json` | 2026-11-30 16:12 | 5eac5bb | 4a4c7f9 | Live catalog lookups (Issue 2) |
| `profile-lila-sample-…17-26-44.json` | 2026-12-01 17:26 | e54b745 | f903323 | Profile for Lila's sample list (AC4) |
| `profile-hard-no-common-…17-26-49.json` | 2026-12-01 17:26 | e54b745 | f903323 | Profile for the nothing-in-common list (AC5, partial) |
| `early-test-*` (3 files, 17:39) | 2026-12-01 17:39 | f903323 | a2b0a5b | Early test T14/T15 (unexpected vs familiar) |
| `comparison-v1/` (3 rated files) | 2026-12-01 17:56 | 055f0be | f319739 | AC8, Palate vs plain Gemini, rated. Predates catalog checks, three-stop slider and different-creators rule |
| `feedback-fixes-…19-24-03.json`, `…19-25-31.json` | 2026-12-01 19:24–19:25 | f319739 | 01b4a8e | Live checks for the album-as-book fix and descriptions |
| `distinct-creators-…19-36-35.json` | 2026-12-01 19:36 | 01b4a8e | 58d68db | Nine sets, no repeated creator |
| `comparison-v2/` (3 files; **only `lila-sample-movie` rated**, on 2026-12-03) | 2026-12-01 19:57 | c9cc90c | 1735ebf | AC8 sheets with the then-current version. Rated one list: Palate 5/3/4 vs plain Gemini 4/3/4. The other two are unrated. |
| `unique-across-slider-…23-28-33.json` | 2026-12-01 23:28 | c9cc90c | 1735ebf | 33 picks across slider moves, 0 repeated titles |
| `ac5-before-2026-12-02T21-34-32-971Z.json` | 2026-12-02 21:34 | e15c883 | (recorded in file; tree was dirty only with the new `scripts/live-ac5.js`) | AC5 before the fix, 5 runs per list |
| `ac5-after-2026-12-02T21-36-18-260Z.json` | 2026-12-02 21:36 | e15c883 | (recorded in file; dirty with the fix itself, committed next) | AC5 after the fix, 5 runs per list |
| `repeat-2026-12-03T16-02-40-987Z.json` | 2026-12-03 16:02 | 89c8a6e | (recorded in file; dirty with the new `scripts/live-repeat.js`) | Four repeated trials of the checkable criteria (Issue #7) |

Not indexed by commit: `user-testing-2026-12-01.md` (a written findings log) and `*-key.json` files (answer keys for blind rating; do not open before rating).
