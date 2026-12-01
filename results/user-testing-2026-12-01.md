# User testing, 2026-12-01: findings and fixes

Lila used the running site and reported three problems. Each is recorded with its cause, the change, and the evidence.
Live outputs: `results/feedback-fixes-*.json` (run with `npm run live:feedback`). Automated tests: `npm test` (62 passing).

## 1. A recommendation labeled "book" was an album

- **Report:** asked for books, Palate returned "Either/Or" by Elliott Smith (1997), which is an album.
- **Cause:** the only check was the model's own `category` label. The model labeled an album as a book and the label passed.
- **Fix:**
  1. The prompt now states that an album or band is an "artist", never a book, and that a book needs a real author.
  2. Every recommended movie, show, book or artist is checked against its real catalog (TMDB, Open Library, iTunes). For books the catalog entry must name a matching author. If a pick fails, the model is asked again with feedback (up to 3 tries); after that failing picks are dropped and at least 2 must remain. Place and food have no catalog and are not checked. If a catalog is down, the check is skipped instead of blocking.
- **A mistake of mine, caught by live testing:** my first version still let "Either/Or / Elliott Smith" through, because Open Library has an entry "Either/Or, Part II" with no author and I treated a missing author as acceptable. Mocked tests passed, only the real catalog exposed it. Fixed: an entry with no author cannot confirm a book.
- **Other live findings:** Open Library's first-publish years are unreliable (it gave A Little Life as 2008), so book years are no longer taken from the catalog. Adding the author to the search can hide real books, so the search is title first, then title plus author.
- **Evidence:** live check of 12 known items. Real books verified, the Elliott Smith "book" and a made-up book failed. Three live runs asked for books for a music-heavy list at all three slider stops returned only real books, each confirmed.
- **Known limit:** a real book can be rejected when the catalog files it under another title (Sebald's "The Rings of Saturn" is listed as "Die Ringe des Saturn"). That only makes Palate choose a replacement. The catalogs are also free services, so a pick can be unverified when one is slow.

## 2. Slider needed three clearly different stops

- **Report:** wanted at least three distinct positions: far left, middle, far right.
- **Change:** the slider now snaps to three labeled stops: Familiar (0), A step further (50), Unexpected (100). The labels are clickable. The middle band was rewritten to be its own thing: a different creator and a neighboring genre, era or region, neither obvious nor far-out. The old "adjacent" wording is gone.
- **Evidence (live, books, folk-music list):** titles shared between stops: 0 vs 50: 0, 0 vs 100: 0, 50 vs 100: 1 (one title appeared at both 50 and 100).
- **Caveat:** the earlier early-test (T14/T15) and AC8 results were produced before this change. T14 and T15 used slider 0 and 100, whose instructions did not change. AC8 used slider 50 with the old "adjacent" wording, so that Palate set reflects the previous middle band and the plain-prompt comparison has not been rerun.

## 3. Writing a description for things like sushi felt like a chore

- **Report:** for items without a catalog (food, place, other) having to describe them is annoying. "I shouldn't need to describe sushi or pasta."
- **Change:** for food, place and other, Palate now writes a short description automatically. The user can keep it, edit it, or write their own ("Write it for me" / "I'll write my own"). When a catalog search finds nothing, the same two options are offered. If the model does not confidently recognize the item it says so and asks for the user's own description, instead of inventing one. Items are marked "written by Palate" (and become "described manually" if edited), and the profile prompt labels the source.
- **Evidence (live):** sushi, pasta and Copenhagen each got an accurate two-sentence description; a made-up item was correctly declined (`recognized: false`). In the browser, the sushi description appeared automatically, an edited pasta description was saved as the user's own, and the unknown item fell back to writing their own.
- **Limit:** descriptions come from the model's own knowledge, not a web lookup, so an obscure item may be declined or described thinly. Using Wikipedia as a source was considered but would add a new external service, so it was not done.

## 4. Two of the three recommendations were by the same artist

- **Report:** a set came back with two of its three picks by the same artist.
- **Cause:** the only duplicate check compared titles, so two different works by one creator were allowed.
- **Fix:** the prompt now requires three different creators. The validator rejects any set where two picks share a creator (ignoring case and punctuation), and treats an artist pick and another pick credited to that artist as the same maker. A rejected set is retried with the reason in the prompt. After catalog verification, if the catalog authors reveal a shared creator the model's own labels hid, the later pick is replaced the same way. Different people with similar names (Phoebe Bridgers vs Phoebe Waller-Bridge) are not treated as the same.
- **Evidence:** mocked tests for the exact cases (same creator written two ways, artist plus their album, catalog-revealed duplicate, retry with feedback). Live run on the music-heavy list (`npm run live:distinct`, saved in `results/distinct-creators-*.json`): artists, random and books at all three slider stops, 9 sets, 0 with a repeated creator. An earlier live run of 6 sets also had none.
- **Limits:** this catches the same creator, not close relatives (a band and a member's solo project are different makers). Once, in the earlier run, a book set failed with "Could not confirm these recommendations are real" after three tries and the user would have seen an error. In the final run one "random" set came back with 2 picks because a third was dropped after three tries. Both come from the strict real-catalog check and are rare.
