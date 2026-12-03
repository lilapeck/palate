# Palate: Specification

Companion to [README.md](README.md) (the proposal). Status: **draft for review**. Anything marked *Open* is a decision still to be made with Lila.

## 1. User need

People who know what they like find that recommenders keep feeding them more of the same, and each app sees only one slice of their taste (music, or shows, or books). They want recommendations based on their **whole, cross-category taste**, with a believable explanation of the connection, and a way to ask for something **outside** their usual consumption.

First user and judge: Lila (the author's own taste is the first test case), then a few friends using their own lists.

## 2. What the app does (core path)

1. **Add tastes.** The user types an item and tags it: movie, TV show, song, artist, book, place, food, or other.
2. **Recognize or describe.** For movie/TV/song/artist/book, Palate looks the item up so it knows *which* thing is meant. If the lookup finds nothing (or the category has no lookup: place, food, other), Palate says so and lets the user write a short description.
3. **Build the taste profile.** The language model reads the whole list and describes the qualities that connect the items, tied back to specific items. If the items have little in common, the profile says so.
4. **Recommend.** The user picks a category (movie, TV show, book, artist, place, food, or "random") and a position on the **familiar ↔ unexpected** slider. Palate returns a few recommendations, each with a "why this fits you."

Items already in the user's list are never recommended.

**Deferred** (only if time remains): thumbs up/down memory feeding back into the profile, taste map, blend mode, account imports (Spotify, Letterboxd, Goodreads, Netflix).

## 3. Sources and assumptions

| Source | Used for | Access | Notes |
| --- | --- | --- | --- |
| Gemini API (Google), free tier | Taste profile; recommendations and explanations | `GEMINI_API_KEY`, server-side only | Model name set by `GEMINI_MODEL`. Free tier has rate limits and may return 503 "high demand"; Google may use free-tier prompts to improve its products, so only Lila's own or fictional lists are sent. |
| iTunes Search API | Recognizing songs and artists | No key | Rate-limited; returns multiple candidates. |
| Open Library Search API | Recognizing books | No key | Coverage of obscure titles is uneven. |
| TMDB API | Recognizing movies and TV shows | Free API key (Lila must create the account) | Attribution required. |

Assumptions: lookup services are used only to disambiguate and to supply a canonical title, creator, year and short description. The model may know items they do not return. A lookup hit is not proof of quality or fit. Text returned by lookup services is treated as data, never as instructions to Claude or to the development agent.

## 4. Decisions made

| Decision | Choice | Decided |
| --- | --- | --- |
| Stack | Node + Express server, plain HTML/JS front end, no build step | 2026-11-30 |
| Taste storage | Browser `localStorage` (no accounts, no database) | 2026-11-30 |
| Hosting | Local only for now; hosting and per-visitor cost limits deferred to a later decision | 2026-11-30 |
| Language model | Google Gemini free tier instead of the Claude API (Lila chose not to pay for API credit). Model name is configurable so it can be swapped later. | 2026-12-01 |

*Open:* what to do if TMDB access is not set up in time (fallback: movies/TV take a manual description like place/food).
*Open:* hosting plus a usage limit so visitors do not use up Lila's Gemini free-tier quota (also a consult question).

## 5. Boundaries

- The Gemini and TMDB keys live only in a git-ignored `.env`, are read only by the server, and never appear in the repo, the browser, logs, tests, or results files.
- Saved tests and results use fictional or Lila-approved lists. Friends' lists are used only with their permission and are not committed without it.
- Tastes are stored only in the visitor's own browser. The server does not persist them. Item text is sent to Google (Gemini) and the lookup services in order to do the work, and the UI says so.
- Palate recommends; it does not purchase, book, or message anything.

## 6. Acceptance criteria and test cases

Automated tests use **mocked** Gemini and lookup responses so they run free and repeatably (`npm test`). **Live** checks call the real services with Lila's key, are run by hand or by a `npm run live:*` script, and their outputs are saved in `results/`. **Judgment** checks are made by Lila (and friends) and recorded with the inputs and her reasoning.

| ID | Criterion (observable) | Test case | Type |
| --- | --- | --- | --- |
| AC1 | Given the page, when the user enters a name and picks one of the 8 categories, the item appears in the list with its tag; it can be removed; the list survives a page reload. Empty names and unknown categories are rejected with a message. | T1 add/remove/reload in a browser; T2 empty name and invalid category rejected by the API and the form | Automated + browser walkthrough |
| AC2 | Given an item in a lookup category, when added, the app shows the matched canonical item (title, creator, year); if there are several plausible matches the user chooses one. | T3 "Normal People" (book) matches a book; T4 "Clairo" (artist); T5 an ambiguous title (e.g. "Heat", movie) shows several candidates | Automated (mocked) + live smoke |
| AC3 | Given an item the lookup cannot find (or a category without lookup), when added, the app says it could not recognize it and asks for a short description; the item is saved as "described manually," and the description is what the model later sees. | T6 obscure item ("hard case" below); T7 place/food/other go straight to description | Automated + browser |
| AC4 | Given a list of 3 or more items, when the user builds the profile, the app shows a summary and 3–5 named qualities, each citing the items from the list that support it, with no item cited that is not in the list. | T8 Lila's list; T9 schema check: every cited item exists in the input | Automated (schema, mocked) + live + judgment |
| AC5 | Given a list with **nothing meaningful in common**, the profile states that the connection is weak or that the list splits into separate groups, instead of inventing one overall theme. | T10 hard case: horror movies, jazz, Tokyo, streetwear | Live + judgment |
| AC6 | Given a profile, a category and a slider position, the app returns 3 recommendations in that category, none already in the user's list, each with a "why this fits you" that names at least one specific item or quality from the profile. | T11 each category returns 3 items; T12 no recommendation duplicates an input; T13 each explanation references the profile | Automated (mocked) + live |
| AC7 | **Unexpected differs from familiar.** For the same list and category, picks at the unexpected end are not the familiar picks relabeled: at most 1 of 3 titles is shared, and in a blind side-by-side Lila can say which set is the unexpected one more often than chance and judges at least some unexpected picks "wouldn't have found, glad to see." | T14 same profile, slider at both ends, compare titles; T15 blind label-guessing on 3+ lists | Live + judgment |
| AC8 | **Comparison.** On the same list, Palate's output is compared with plain Gemini (same model, one-line prompt) given only "recommend me a [category], I like X, Y, Z." Lila (and friends) rate each blind on fit, surprise, and whether the explanation is convincing. Results are reported even if Palate does not win. | T16 baseline vs. Palate on 3+ lists, recorded in `results/` | Judgment |
| AC9 | If Gemini or a lookup service fails (missing key, timeout, rate limit, 503 high demand), the user sees a plain message and keeps their list; the server never returns the key or a stack trace. | T17 server started with no key; T18 mocked 429/timeouts | Automated |
| AC10 | The API key does not appear in tracked files or in anything sent to the browser. | T19 `git grep` for key patterns and `.env` ignored; T20 inspect the HTML/JS and API responses served | Automated + manual |

### Hard cases (must be run and the results kept, even if they fail)

- **Nothing in common** (T10): horror movies, jazz, Tokyo, streetwear. Failure = a confident, invented unifying theme.
- **Obscure or unrecognized item** (T6): a real but tiny item, and a made-up one. Failure = Palate pretends it recognized it, silently drops it, or the model invents facts about it instead of using the user's description.
- **Unexpected vs. familiar** (T14, T15): the "unexpected" end collapses into the familiar picks with different wording.

### Comparison method (AC8)

Same lists, same category. Output A = Palate (profile + slider); output B = the same Gemini model with a one-line prompt (this isolates what Palate's profile and structure add). Lila also pastes the same list into the claude.ai chat by hand as a second, free baseline C, as the README proposed. Shuffle and hide which is which, rate 1–5 on fit, surprise, and explanation, and write one sentence on why. Use 3+ lists (Lila's, the hard-case list, and a friend's if they agree). A single-category recommender (e.g. a streaming service's suggestions) is looked at informally for the same inputs. Subjectivity is acknowledged; the record of *what was rated and why* is the evidence.

## 7. Early test

Before the full interface exists, a script runs Lila's own list through profile + recommendation at both ends of the slider and saves the output to `results/`. It tests the central promise (are the unexpected picks interesting and the explanations convincing?) and covers T8, T14.

## 8. Time

About 11 days remain (2026-11-30 to 2026-12-11) at about 4 hours a week, so roughly 6 hours of work. The core path is issues 1–4; everything else is deferred. *(README.md still says "3 weeks at 8 hours a week" and should be updated to match.)*

## 9. Evaluation questions and standards

*Added 2026-12-02 (Issue #5). No acceptance criterion above was changed; this makes explicit how they are judged. The wording of the seven questions is a restatement of the proposal's success tests, for Lila to confirm.*

**The seven questions** (each maps to the criteria above):

1. Do I like the familiar picks? (AC6, AC8)
2. Are some unexpected picks ones I would not have found, and am I glad to see them? (AC7)
3. Does each "why this fits you" name a real, specific connection rather than filler? (AC4, AC6)
4. Given a list with nothing in common, does Palate say so instead of inventing a theme? (AC5)
5. Are obscure or unrecognized items handled honestly (asks me, never invents facts)? (AC3)
6. Does Palate beat plain Gemini given the same list, rated blind? (AC8)
7. When something fails, do I get a plain message, and do keys stay out of the repo and browser? (AC9, AC10)

**Standards for judging a set** (1 to 5, rated blind with the answer key unopened):

- **Fit:** would I actually try these? 5 = I'd try all three; 3 = one or two; 1 = none.
- **Surprise:** would I have found these myself? Higher means less obvious. Judge only after it has been "wouldn't have found" *and* "glad to see"; surprise that I dislike does not count as a good unexpected pick.
- **Explanation:** 5 = names a specific quality shared with specific items from my list and I agree; 3 = plausible but generic; 1 = filler or wrong about my list.
- Repeated runs are reported as pass rates (Issue #7), and unflattering results stay in the record.

## 10. Revision log

Each change after the first build, with the evidence that caused it. Commits are real hashes from the git log. Result files before Issue #5 are tied to commits by timestamp only; see [`results/INDEX.md`](results/INDEX.md).

| Date | Change | Why (evidence) | Commit |
| --- | --- | --- | --- |
| 2026-11-30 | Add and tag tastes; lookup via iTunes, Open Library, TMDB | Issues #1, #2 | 5eac5bb, 4a4c7f9 |
| 2026-12-01 | Switch from Claude API to Gemini free tier | Lila would not pay for API credit | e54b745 |
| 2026-12-01 | Profile and recommendations with slider | Issues #3, #4; `results/profile-*`, `early-test-*` | f903323, a2b0a5b |
| 2026-12-01 | Editorial redesign | Lila's design brief | 055f0be |
| 2026-12-01 | AC8 comparison, Palate vs plain Gemini (near tie) | `results/comparison-v1/` | f319739 |
| 2026-12-01 | Catalog-verify picks; three slider stops; AI-written descriptions | Album shown as a book; Lila's feedback; `results/user-testing-2026-12-01.md` §1–3 | 01b4a8e |
| 2026-12-01 | Require three different creators | Two of three picks by one artist; §4 | 58d68db |
| 2026-12-01 | README status and write-up | Documentation | a1a4ce1, c9cc90c |
| 2026-12-01 | Descriptions always populate; unique picks across slider; Clear all / Download / Upload | Lila's feedback; §5–7 | 1735ebf |
| 2026-12-02 | Record commit and dirty flag in every live result; results index; this section | Issue #5 | e15c883 |
| 2026-12-02 | AC5 fix: with a weak connection the summary must open by saying there is no single thread; the model decides connection before writing the summary | Before: all 5 runs flagged the list weak, but by my reading 3 of 5 summaries still stated one theme. After: 5 of 5 open with the split. Strong/partial lists unchanged. `results/ac5-before-*.json`, `results/ac5-after-*.json`; Issue #6 | 89c8a6e |
| 2026-12-03 | Repeat the checkable criteria 4 times and report pass rates; note on edited tests | Issue #7; `results/repeat-2026-12-03T16-02-40-987Z.json`, `results/edited-tests.md` | 326ad7a |
| 2026-12-03 | README and write-up: decisions linked to commits, data notice, AI-use note, Verdict, AC5 and repeat results, round two noted as unrated; issues #9–#11 opened for unresolved work | Issue #8 | b888425 |
| 2026-12-03 | Rated one round-two AC8 sheet (movies, sample list): Palate 5/3/4 vs plain Gemini 4/3/4 (fit/surprise/explanation); near tie conclusion unchanged | `results/comparison-v2/` | 8002de3 |
| 2026-12-03 | Docs corrected after review with Lila: friends tried the site informally (about four), hosting still undecided, wording on the key scan and the collaborative filtering decision | `results/friend-feedback-2026-12.md` | f762ebd |
| 2026-12-03 | Browser note updated (also used in Chrome and Safari, unrecorded); early-test claim confirmed by Lila | Review with Lila | *this change* |
