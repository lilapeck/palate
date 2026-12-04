# Palate

*AI 1010 final project: Lila Peck*

**Status (Dec 3, 2026):** the core path works end to end: add tagged tastes, recognize them, build a taste profile, and get recommendations with a "why this fits you" and a three-stop familiar ↔ unexpected slider. It runs locally, not online. The first test results are mixed and honest: the unexpected end really is different from the familiar end, but Palate was **not clearly better than plain Gemini** on my small comparison. Since then I also fixed the hard-case summary (below) and repeated the checkable criteria several times. Details are in [What the tests showed](#what-the-tests-showed) and [Limits](#limits-and-what-is-unresolved).

## Start here: key decisions and the records behind them

1. **Not paying for the Claude API, so Gemini's free tier.** I rejected the planned model provider on cost; the spec and issues were updated to match. [SPEC §4](SPEC.md#4-decisions-made), commit `e54b745`.
2. **Don't trust the model's own labels.** I reported a "book" that was an album; the first fix still let it through, and only a live check found why. Picks are now checked against real catalogs. [Findings §1](results/user-testing-2026-12-01.md), commit `01b4a8e`.
3. **Make the slider three distinct stops and never repeat a pick.** My own use showed the same picks at every position, which led to three stops, different creators, and no repeats across moves. [Findings §2, §4, §6](results/user-testing-2026-12-01.md), commits `01b4a8e`, `58d68db`, `1735ebf`.
4. **A list with nothing in common must not get an invented theme.** One documented fix cycle with before and after runs and a regression check. [Issue #6](https://github.com/vanderbilt-ai-studies/palate/issues/6), `results/ac5-before-*.json` and `results/ac5-after-*.json`, commit `89c8a6e`.
5. **Standards and the evidence trail were committed before I rated round two.** [Issue #5](https://github.com/vanderbilt-ai-studies/palate/issues/5), [SPEC §9–10](SPEC.md#9-evaluation-questions-and-standards), commit `e15c883`; the verdict is in [WRITEUP.md](WRITEUP.md).

## Demo

[![Palate demo video](https://img.youtube.com/vi/yqeQM5hAj_k/hqdefault.jpg)](https://youtu.be/yqeQM5hAj_k)

*A short screen recording of Palate (click to watch on YouTube). To run it yourself, see [How to try it](#how-to-try-it).*

## The ambition

Every app I use knows one slice of my taste. Spotify knows my music, Netflix knows my shows, and Goodreads knows my books. But my taste isn't split up like that. The same thing that makes me love a certain album is probably why I like a certain movie, city, or coffee shop. **Palate** is a website where anyone can drop in the things they love, from any category, and get recommendations based on their *whole* taste, with an explanation of why each one fits.

You type in things like *Clairo*, *The Social Network*, *Normal People*, matcha, Copenhagen, and rainy days. Palate figures out the less obvious thread connecting them, something like *"intimate, understated, a little nostalgic, makes ordinary life feel cinematic"*, and turns that into a **taste profile**. Then you choose what you want (a movie, a book, an artist, a place, food, or something random) and it recommends things that fit the profile, not just things similar to one item.

It's for people like me, who have a strong sense of what they like but find that recommendation algorithms keep feeding them more of the same. **The stretch** is getting AI to recommend something *outside* what you already consume and still explain the hidden connection convincingly. A slider lets you move from *familiar* (almost guaranteed to like it) to *unexpected* (take a risk).

## The opportunity

Before generative AI, linking a song to a city to a novel would have needed hand-built tags for everything. A language model can read a mixed list and reason about mood, style, and era across categories, then put that reasoning into words. What I bring is my own taste as the first test case, and the judgment to say whether a recommendation actually feels like *me* or is just generic "indie aesthetic" filler.

## The approach

A **web app**, built with an AI development agent's help (Claude, in Claude Code). Inside the app, a language model (**Google Gemini's free tier**; I planned Claude but chose not to pay for API credit) does the profile and recommendations.

1. **Add your tastes.** *Built.* Type an item and tag it (movie, TV show, song, artist, book, place, food, other). Palate checks movies and TV against TMDB, music against the iTunes Search API, and books against Open Library, so it knows *which* thing you mean; if several match, you choose. For food, places and "other" there is no catalog, so Palate writes a short description for you, which you can edit or replace with your own. Catalog matches get a written description too, and any item missing one has an "Add description" button. If a lookup finds nothing, it says so and offers the same choice.
2. **Build the taste profile.** *Built.* The model reads the full list and describes the qualities that connect it, each tied to the items it came from, and says how strongly the items connect. If they don't, it is supposed to say so.
3. **Get recommendations.** *Built.* Pick a category and one of three stops (Familiar, A step further, Unexpected) and get three recommendations by three different creators, each with a "why this fits you" and the items it connects to. Moving the slider never repeats a pick: Palate skips anything it already showed you for that list. Each pick is checked against a real catalog so it isn't invented or in the wrong category.
4. **Memory.** *Partly built.* Your tastes are saved in your own browser, so they survive a reload, and you can download your list as a file, upload it again (on another device or browser), or clear it. The 👍/👎 feedback that was meant to improve the profile over time was **not built**.

**Not built** (the "later, if there's time" ideas): the visual taste map, "blend" mode, and Spotify / Letterboxd / Goodreads / Netflix imports. There are also no accounts and no hosting.

**Early test:** I ran my own list through profile + recommendations at both ends of the slider before most of the interface existed (`npm run live:early-test`). Results below.

## The evidence

What I set out to show, from the proposal:

- **Success looks like:** given a mixed list, the profile describes something real rather than vague praise. I like most of the "familiar" recommendations, and at least some of the "unexpected" ones are things I wouldn't have found but am glad to see, with explanations I find convincing. Typed items are recognized correctly, and unknown ones are handled gracefully.
- **Comparison:** the same request to a plain model ("recommend me a book, I like X, Y, Z") without Palate's taste profile and structure.
- **A case that could expose weakness:** a list with little in common (horror movies, jazz, Tokyo, streetwear), an obscure item it can't look up, and whether the "unexpected" end really differs from the familiar one.
- **Who judges:** me, for all the ratings. About four friends also tried the site informally and gave feedback, but did not rate anything blind ([notes](results/friend-feedback-2026-12.md)).

## What the tests showed

Every criterion and test case is in [SPEC.md](SPEC.md). Raw outputs, ratings and keys are in [`results/`](results/).

**Automated:** 83 tests pass (`npm test`), using fake Gemini and lookup responses so they run free, offline and repeatably.

**Recognition (live):** "Normal People" found Sally Rooney's book; "Clairo" and "Sofia" found the right music; "Heat" returned five candidates for me to choose from; a made-up title found nothing and went to the description step. Lookups are fuzzy: an invented artist name still returned real artists, so Palate asks you to confirm rather than assuming.

**Does "unexpected" really differ from "familiar"?** Yes, in this test. On three lists, the slider's two ends shared **0 titles**, and in a blind side-by-side I picked the unexpected set correctly **3 out of 3 times**, each time naming a pick I was glad to see (*Chungking Express*, *The Rings of Saturn*, *Cure*). Caveats: one judge, three lists, and the unexpected set happened to be "B" every time.

**The hard case (a list with nothing in common):** the profile always said the connection was **weak** (5 of 5 runs). But the summary sentence often still reached for one loose theme ("you are drawn to intense sensory worlds"): reading five runs myself, about 3 of 5 did. That was the first result here, and I treated it as a bug. I changed the profile prompt so that with a weak connection the summary must open by saying the items share no thread, and made the model decide the connection before writing the summary ([Issue #6](https://github.com/vanderbilt-ai-studies/palate/issues/6)). After the change, 5 of 5 hard-list summaries opened with the split, and my two other lists still came back strong/partial (`results/ac5-before-*.json`, `results/ac5-after-*.json`). Small sample, and I read the summaries myself.

**Repeated live checks (Issue #7):** four trials on my sample list, moving the slider 0 → 50 → 100 → 0 for movies and artists, plus descriptions. 31 of 32 sets came back (one failed with "Gemini is very busy"). Of those 31: 3 picks each, three different creators, no pick already in my list, no repeated title across slider moves, every pick confirmed in a real catalog, every pick explained: **31 of 31 on each**. Descriptions written: 16 of 16 (including "united states of america"). These are code-checkable rules, not whether the picks are *good*, which is my rating. Raw file: `results/repeat-2026-12-03T16-02-40-987Z.json`. Test assertions I changed on purpose are listed, with reasons, in [`results/edited-tests.md`](results/edited-tests.md).

**Palate vs plain Gemini (my ratings, 1 to 5, three lists, blind):**

| | Fit | Surprise | Explanation |
| --- | --- | --- | --- |
| Palate | 4.00 | 4.00 | 4.67 |
| Plain Gemini (same model, one-line prompt) | 4.33 | 3.67 | 4.33 |

Palate won one list and two tied. The gaps are at most 0.33 points, which on three lists and one judge I can't tell from noise. Palate was slightly more surprising and better explained; plain Gemini fit me slightly better. On the hard list, both gave two of the same three movies. The planned comparison with the claude.ai chat was **not completed**: no answers were pasted, so it is excluded. One of the three lists is a made-up person, so its "fit" ratings are weaker evidence. This comparison used the middle slider stop with the wording from before the redesign below.

**What using the site turned up (all fixed, see [`results/user-testing-2026-12-01.md`](results/user-testing-2026-12-01.md)):**
1. A "book" recommendation was an album (*Either/Or* by Elliott Smith). Cause: the app trusted the model's own category label. Fix: picks are now checked against real catalogs, and my first fix still let the case through because a catalog entry with no author counted as a match. Real data exposed that, and the mocked tests did not.
2. The slider needed three clearly different stops, so it now snaps to three, with a rewritten middle band.
3. Having to describe sushi or pasta felt like a chore, so Palate now writes the description and I can edit it.
4. Two of the three picks were by the same artist. Cause: the duplicate check only compared titles. Fix: three different creators are now required. Across 9 live sets afterwards, none repeated a creator.

## Limits and what is unresolved

- **Recommendations can still be wrong or thin.** The catalog check only covers movies, TV, books and artists. Places and food are not verified. It can wrongly reject a real book filed under another title (Sebald's *The Rings of Saturn* is listed under its German name), which makes Palate choose a replacement. Rarely it returns only two picks, or says it couldn't confirm the picks and asks you to try again.
- **The profile can be generic.** On my own list every quality cited real items from my list, but the wording leaned on stock phrasing ("modern melancholy"). Whether it feels like *me* is my call, and I haven't recorded that judgment yet.
- **The evidence is small:** one judge (me) for the ratings, three lists per test, one made-up list. About four friends tried it and said it was fun and accurate (many recommendations were things they had already consumed and liked), but that is informal and self-reported, and it also hints that Palate can suggest things someone has already seen ([notes](results/friend-feedback-2026-12.md)). The A/B runs came out "B" every time, which is probably luck but I can't rule out something odd in the shuffle.
- **Older results predate the fixes.** The early test and the Palate-vs-plain comparison (round one, the rated one) were run before catalog checking, the three-stop slider and the different-creators rule. A second round with the current version was generated for three lists, and I rated **one of them** (movies, my sample list; `results/comparison-v2/`): Palate fit 5, surprise 3, explanation 4 versus plain Gemini 4, 3, 4. That is one list and one judge, and Palate was Set B again (an odd streak I can't explain), so it does not change the conclusion: round one remains my AC8 evidence and the result is still a near tie. The other two round-two lists were not rated. Which commit each older result came from is only reconstructed from timestamps ([`results/INDEX.md`](results/INDEX.md)).
- **Not online.** Putting it on the web would need a host, a per-visitor limit, and someone's API quota. For now it runs locally; I have not decided on hosting yet ([issue #9](https://github.com/vanderbilt-ai-studies/palate/issues/9)).
- **Privacy and cost:** the whole list is sent to Google Gemini and the lookup services each time. Google may use free-tier prompts to improve its products, so I only use my own or fictional lists. The free tier is rate limited and sometimes returns "high demand," so the app retries a couple of times and then shows a plain message.
- **Browsers:** my systematic checks (layout at phone and tablet widths, the interactions in the evidence above) were done in the built-in preview only. I have also used the site in Chrome and Safari, but not in a recorded, systematic way, and not in Firefox.

## Collaborative filtering (suggested at my consult)

At my consult I was pointed to a tutorial on [building a recommendation engine with collaborative filtering](https://www.geeksforgeeks.org/machine-learning/build-a-recommendation-engine-with-collaborative-filtering/). It builds an *item-item* recommender: a table of which users rated which items, a similarity score between items, and the top few most similar items to one you pick. Its example uses a book-ratings dataset of about 1.1 million ratings from roughly 280,000 users.

I did **not** build or test this, so I can't say how it would perform on my lists. I didn't use it as Palate's core because the setup is different:

- **No crowd to learn from.** It needs many people's ratings. Palate starts from one person's list, has no accounts, and keeps tastes in that person's browser, so there is no ratings table.
- **One catalog at a time.** It works inside a set of rated items (books in the tutorial). Palate connects music, films, places and food, and no shared ratings exist across those.
- **It finds more of the same, by design.** It suggests what people with similar histories liked. The problem I set out to work on is getting *past* "more of the same," and the method gives no sentence on why an item fits or a way to reach for the unexpected.

Where it could fit later: once enough people use Palate and give 👍/👎 (not built), that data could add a collaborative signal next to the model's, or support the "blend" idea. It is also the kind of single-category recommender I planned to compare against, and that comparison is **not done**.

## How to try it

Needs Node 20 or newer.

```bash
git clone https://github.com/vanderbilt-ai-studies/palate.git
cd palate
npm install
cp .env.example .env     # then add your own keys (below); never commit .env
npm start                # http://localhost:3000
npm test                 # automated tests, no network, no cost
```

Keys go in `.env`:
- `GEMINI_API_KEY`: a free key from Google AI Studio. `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`; bigger models can be slow or busy on the free tier.
- `TMDB_API_KEY`: a free key from themoviedb.org (movie and TV lookup). Without it, movies and TV fall back to writing a description.

Live checks (real services, use quota; save to `results/`, each recording the git commit and a dirty flag): `npm run live:lookup`, `live:profile`, `live:early-test`, `live:comparison`, `compare:summary`, `live:feedback`, `live:distinct`, `live:unique`, `live:ac5`, `live:repeat`.

## Decisions, and how I directed the work

I worked from a written plan rather than asking for the whole app at once:

- [SPEC.md](SPEC.md): the user need, sources, boundaries, and observable acceptance criteria (AC1 to AC10) tied to test cases (T1 to T20), including my comparison and hard cases.
- [CLAUDE.md](CLAUDE.md): short guidance for the development agent: how to run and test, what not to change, never touch keys, and to stop and ask when blocked or when a decision is mine.
- Four bounded issues for the core path, each with acceptance criteria and a stop condition: [#1 add and tag tastes](https://github.com/vanderbilt-ai-studies/palate/issues/1), [#2 recognize or describe](https://github.com/vanderbilt-ai-studies/palate/issues/2), [#3 taste profile](https://github.com/vanderbilt-ai-studies/palate/issues/3), [#4 recommendations and slider](https://github.com/vanderbilt-ai-studies/palate/issues/4). For each, the agent built it, ran real tests, and showed me the evidence; I reviewed before anything was committed.

Later issues, opened before the work: [#5 evidence trail](https://github.com/vanderbilt-ai-studies/palate/issues/5), [#6 AC5 fix](https://github.com/vanderbilt-ai-studies/palate/issues/6), [#7 repeated checks](https://github.com/vanderbilt-ai-studies/palate/issues/7), [#8 docs](https://github.com/vanderbilt-ai-studies/palate/issues/8). Still open, not started: [#9 hosting](https://github.com/vanderbilt-ai-studies/palate/issues/9), [#10 👍/👎 feedback](https://github.com/vanderbilt-ai-studies/palate/issues/10), [#11 collaborative filtering comparison](https://github.com/vanderbilt-ai-studies/palate/issues/11).

Decisions I made, with the commit where each landed (the full log is in [SPEC.md §10](SPEC.md)):

| Decision | Commit |
| --- | --- |
| Node + Express, plain HTML/JS; tastes in the browser only; local only | `5eac5bb` |
| **Gemini free tier instead of paying for Claude** | `e54b745` |
| Editorial visual redesign | `055f0be` |
| Check recommendations against real catalogs; three slider stops; AI-written descriptions | `01b4a8e` |
| Require three different creators per set | `58d68db` |
| Unique picks across slider moves; Clear all / Download / Upload | `1735ebf` |
| Record commit + dirty flag in every result; results index | `e15c883` |
| AC5 fix (weak connection summary) | `89c8a6e` |
| Repeated pass-rate checks; edited-tests note | `326ad7a` |

I also judged and rated the outputs myself. Problems I found while using the site became fixes with evidence, not silent patches.

## Questions I started with, and where I landed

1. **Letting other people use it:** for now it is local, with my key on my own machine only, and I used the free Gemini tier so a mistake costs nothing. Friends tried it informally. Putting it online would need a per-visitor limit, and I have not decided on it yet (issue #9).
2. **Memory:** the browser is enough for now (tastes survive a reload). No accounts. Feedback-driven memory wasn't built.
3. **Scope:** I built the slider (now three stops) and not the taste map.
4. **Evaluating "taste":** blind A/B sets, my 1 to 5 ratings on fit, surprise and explanation with a note each, hard cases on purpose, and keeping failures in `results/`.

## Credits, sources and AI use

- **Built with AI:** Claude (Claude Code) was my development agent for the specification, issues, code, tests and this README, under my direction and review. I decided the stack, storage, model provider and design (hosting is still open), and nothing was committed until I had looked at it. The agent also wrote the first drafts of the write-up; the claims about what I did and learned are mine to confirm. **Inside the app,** Google Gemini writes the profiles, recommendations and descriptions, and I only judged its output against my own taste and the written criteria. Where the agent changed tests I did not request (four assertions), they are listed in [`results/edited-tests.md`](results/edited-tests.md).
- **Data:** movie and TV data from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB. Music data from the iTunes Search API. Book data from [Open Library](https://openlibrary.org). Fonts: Cormorant Garamond and DM Sans via Google Fonts.
- **People's information:** tests and results use my own list or fictional ones. About four friends tried the site; their lists are not stored in this repo (the server keeps nothing). Anything a person types is sent to Gemini and the lookup services as described in the data notice below.

## Data notice: what is sent where

When you use Palate, your server (not your browser) sends these to outside services. Your list itself is stored only in your own browser.

| Service | What it receives | What I do not know |
| --- | --- | --- |
| Google Gemini (free tier) | The names, categories and descriptions in your list, the profile built from them, and the slider position | How long Google keeps free-tier prompts. Google says free-tier prompts may be used to improve its products, so use only your own or fictional lists. |
| TMDB (movies, TV) | The title you typed | Its retention of searches |
| iTunes Search API (music) | The name you typed | Its retention of searches |
| Open Library (books) | The title (and an author when checking a recommendation) | Its retention of searches |
| Google Fonts | Your browser asks it for the fonts when the page loads, so it sees your IP address | Whether it logs this |

API keys stay on the server in a git-ignored `.env`; they are never in the repo, the page or API responses. The "Download my list" file is plain text and holds your descriptions, so treat it like the list itself.
