# Palate: final write-up

*AI 1010 final project, Lila Peck. Repository: https://github.com/vanderbilt-ai-studies/palate*

## What I made

**Palate** is a small web app that builds one taste profile out of things you love from *any* category (a song, a city, a bowl of something) and recommends what to try next, with a "why this fits you" for each pick and a three-stop slider from *familiar* to *unexpected*. It works end to end on my computer. It is **not online** for now: a public link would put every visitor's requests on my Gemini free-tier quota, so it runs locally and I have not decided on hosting yet ([issue #9](https://github.com/vanderbilt-ai-studies/palate/issues/9)).

- **To try it:** the steps are in the [README](README.md#how-to-try-it) (`npm install`, add your own keys to `.env`, `npm start`, open http://localhost:3000). I can also demonstrate it live.
- **Not built:** the 👍/👎 memory, the visual taste map, blend mode, imports, accounts and hosting. My tastes do persist in the browser.

## The problem and what I wanted to prove

Recommenders feed me more of the same, and each one sees only one slice of my taste. The stretch was getting a model to recommend something *outside* what I already consume and still explain a real hidden connection, not generic "indie aesthetic" filler. I wrote down in advance how I would know: I like the familiar picks, at least some unexpected picks are ones I would not have found but am glad to see, a list with nothing in common is not given an invented theme, obscure items are handled gracefully, and Palate beats plain AI given the same list. Those became the acceptance criteria in [SPEC.md](SPEC.md).

## How I directed the agent

I used Claude (in Claude Code) as my development agent, and worked in the course's three phases rather than asking for the whole app at once.

- **Set up:** a specification with observable criteria tied to test cases (AC1 to AC10, T1 to T20), including my comparison and my three hard cases; a short [CLAUDE.md](CLAUDE.md) (how to run and test, what not to change, keep keys out of the repo, and stop and tell me when blocked); and four bounded issues for the core path, each with acceptance criteria and a stop condition: [#1](https://github.com/vanderbilt-ai-studies/palate/issues/1), [#2](https://github.com/vanderbilt-ai-studies/palate/issues/2), [#3](https://github.com/vanderbilt-ai-studies/palate/issues/3), [#4](https://github.com/vanderbilt-ai-studies/palate/issues/4).
- **Build:** one issue at a time. For each, the agent built it, ran real tests, showed me the output, and fixed what failed. Nothing was committed or pushed until I had looked at it.
- **Test and improve:** I used the site myself and reported problems; each became a fix with evidence.

**Decisions that were mine,** which the agent asked me about instead of choosing: the stack (Node + Express, plain HTML/JS), where tastes live (my browser only, no accounts), hosting (local for now, final decision still open), what to do when I did not want to pay for the Claude API (switch to Gemini's free tier, and update the spec and issues to match), and moving the project folder out of iCloud when it kept freezing git. The agent stopped when it was blocked on things only I could do: my `.env` file was missing, and the TMDB account had to be created by me. I also directed the look of the site (an editorial, Scandinavian-minimal design) and judged the outputs myself. About four friends also tried the site informally (below).

## Source judgment

- **Which sources, and why:** Palate recognizes things with free catalogs (TMDB for movies and TV, the iTunes Search API for music, Open Library for books). Those were chosen so the app knows *which* thing I mean instead of guessing. I applied for TMDB's free key as a personal, non-commercial project and credit TMDB on the page.
- **Not trusting the model:** text from catalogs and from users is treated as data, never instructions. The most important lesson was that the model's own labels cannot be trusted: it called an album a book. Recommendations are now checked against the real catalogs.
- **Catalogs are not perfect either:** Open Library's publication years are unreliable (it gave one novel as 2008), an entry with no author must not count as a match, and a real book can be filed under another-language title. I handled each of those and documented the ones I could not fix.
- **Privacy and cost:** every list is sent to Google Gemini and the lookup services; Google may use free-tier prompts, so I use my own or fictional lists for tests, and my keys live only in a git-ignored file (the development agent scanned the project for the real key values during development and found none in the repository). Friends who tried the site entered their own items, which went to Gemini and the lookup services like any other; nothing from their sessions is stored.

## Tests and what they showed

The detailed results are in the [README](README.md#what-the-tests-showed) and in [`results/`](results/). 83 automated tests pass using fake Gemini and lookup responses (free, offline, repeatable); live checks call the real services.

| Criterion | Evidence | Result |
| --- | --- | --- |
| AC1 add, tag, remove, persist | automated tests; browser walkthrough | met |
| AC2 recognize, choose among matches | mocked tests; live lookups; browser | met |
| AC3 unrecognized item handled | made-up item and food/place/other; browser | met (later improved: Palate now writes the description) |
| AC4 profile cites real items | schema tests; live runs | met; I have not recorded my own judgment of how much the profile sounds like me |
| AC5 list with nothing in common | 5 runs before and after a fix, saved in `results/ac5-*.json` | **met after a fix** on a small sample: before, the connection was always flagged weak but about 3 of 5 summaries still stated one theme; after, 5 of 5 open with the split |
| AC6 three picks, right category, no repeats, a reason each | mocked and live | met, after fixes below |
| AC7 unexpected differs from familiar | 0 shared titles on 3 lists; blind guess 3 of 3 | met on a small sample (one judge) |
| AC8 Palate vs plain model | blind ratings on 3 lists | **near tie**: Palate slightly better on surprise and explanation, slightly worse on fit; gaps are at most 0.33 points |
| AC9 failures handled plainly | mocked tests; live run with no key | met |
| AC10 key stays out of repo and browser | key scans; header-only requests | met |

I kept the unflattering results: Palate was not clearly better than plain Gemini, and the planned comparison with the claude.ai chat was not completed (no answers were pasted), so it is excluded. A second comparison round with the current version was generated for three lists, and I rated one (movies, my sample list): Palate fit 5, surprise 3, explanation 4 versus plain Gemini 4, 3, 4. One list and one judge, with Palate again as Set B, so it does not change the near-tie; round one stays my AC8 evidence and the other two round-two lists are unrated.

I also repeated the checkable rules four times on the live services: 31 of 32 sets came back (one "Gemini is busy"), and all 31 passed every rule (three picks, three creators, no repeats across slider moves, catalog-verified, explained), with 16 of 16 descriptions written ([`results/repeat-*.json`](results/)). Those are rule checks, not a judgment of quality. Four test assertions were edited on purpose after behavior changed; each is listed with its reason in [`results/edited-tests.md`](results/edited-tests.md).

## Revisions the evidence caused

Full detail is in [`results/user-testing-2026-12-01.md`](results/user-testing-2026-12-01.md).

1. **A "book" recommendation was an album** (*Either/Or* by Elliott Smith). The app trusted the model's category label. The first fix passed its tests but let the exact case through when I checked against the real catalog, because an entry with no author counted as a match. Only real data exposed that, and mocked tests did not. Fixed, with the case now in the tests.
2. **The slider** became three clearly different stops, with a rewritten middle band.
3. **Describing sushi was a chore,** so Palate now writes a description for items without a catalog and I can edit it, and it declines items it does not recognize instead of inventing.
4. **Two of three picks were by the same artist.** The duplicate check only compared titles. Now three different creators are required, and nine live sets afterwards had no repeats.

Smaller catches along the way: a title-matching bug that made every title look identical (a missing regex flag, found by a test), and a tooling problem where iCloud kept evicting my project files and freezing git.

## What is still unresolved

- Recommendations can still be wrong or thin: places and food are not verified, a real translated book can be wrongly rejected, and rarely a set has two picks or asks me to try again.
- The evidence is small: one judge for the ratings, three lists per test, one made-up list. About four friends tried the site informally, but they did not rate anything blind or on the scales, so their feedback is only an extra signal ([`results/friend-feedback-2026-12.md`](results/friend-feedback-2026-12.md)). The blind A/B sets came out "B" every time, which is probably luck.
- The early test and the rated Palate-vs-plain comparison ran *before* the fixes above; the rerun was generated, and I rated only one of its three lists.
- A comparison with a single-category (collaborative filtering) recommender, which I planned, was not done.
- Not online. Systematic checks were in one browser (the built-in preview); I also used it in Chrome and Safari without recording results, and not in Firefox.

## Collaborative filtering (from my consult)

My consultant pointed me to a [collaborative filtering tutorial](https://www.geeksforgeeks.org/machine-learning/build-a-recommendation-engine-with-collaborative-filtering/): an item-item method over a large book-ratings dataset (about 1.1 million ratings from roughly 280,000 users). I read it and considered it, and decided that the way I built Palate made more sense for what I wanted out of the project, for reasons of fit rather than effort. It needs many people's ratings, while Palate starts from one person's list with no accounts or ratings database. It works within one catalog (books), while Palate crosses music, film, places and food. And it surfaces what similar users liked, which is the "more of the same" I wanted to get past, with no explanation of why something fits me. I did not build or test it, so I make no claim about how it would perform. It could become useful if Palate gathers 👍/👎 from many users, and it is the single-category recommender I planned to compare against, which remains undone ([README](README.md#collaborative-filtering-suggested-at-my-consult)).

## Friends who tried it

About four friends tried Palate informally. By my account, all of them said it was fun, and on many occasions a recommendation was something they had **already consumed and liked**, so they thought it was very accurate. That is a good sign for fit but weak evidence (four people, self-reported, no scores), and it also shows a limit: Palate only avoids what is in the list, so it can recommend things someone has already seen, which is accuracy, not discovery. Early testing returning the same picks at every slider position is what led me to make sure the same result does not appear twice. Notes: [`results/friend-feedback-2026-12.md`](results/friend-feedback-2026-12.md).

## Verdict

Palate does what I set out to build: a mixed list becomes one profile, and recommendations come with a reason and a slider that really moves from familiar to unexpected. It is **not clearly better than asking plain Gemini** on my small comparison (a near tie; Palate slightly more surprising and better explained, slightly worse on fit), so the honest claim is "a more structured, checkable way to get similar quality, with explanations", not "better recommendations". The strongest results are about reliability: wrong picks are now caught against real catalogs, picks do not repeat, and a list with nothing in common is called out. The weakest are about evidence: one judge, small samples, local only. I would not claim more than that.

## What I learned

**What surprised me most was how accurate and niche the recommendations got.** I was excited to see smaller artists featured, not only popular ones, and the same was true in every category.

**Palate and plain Gemini are different things, even though they're similar underneath.** Gemini isn't a platform built for what Palate does: to get this from Gemini you have to start a chat and set it all up yourself. Palate's interface is also fun and intuitive. It makes sense that the results were close, since Gemini is the model behind Palate, so my near-tie says more about what Palate adds around the model (the interface, the profile, the slider, the checks) than about the model.

**Working with the AI agent:** it was pretty good, and the paths it recommended each time proved to be good. But it could get too nitty-gritty about small issues, and I consistently had to tell it to stop doing that and move on.

**My friends' reactions** showed me the idea wasn't only something that excited me. It's a fun idea that people would use. I also liked hearing that some recommendations were things they already loved, because it shows the model is working.

**Next time,** I would explore options besides Gemini, add a memory feature, and look into actually publishing the website.

## Credits, AI use and people's information

- **AI use:** Claude (via Claude Code) was my development agent for the spec, issues, code, tests and documentation, under my direction and review. Inside the app, Google Gemini writes profiles, recommendations and descriptions.
- **Sources:** movie and TV data from [TMDB](https://www.themoviedb.org) (this product uses the TMDB API but is not endorsed or certified by TMDB), music data from the iTunes Search API, book data from [Open Library](https://openlibrary.org). Fonts: Cormorant Garamond and DM Sans via Google Fonts.
- **People's information:** tests and results use my own list or fictional ones. About four friends tried the site; their lists are not stored in the repository (the server keeps nothing), and no keys are committed.
