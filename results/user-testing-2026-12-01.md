# User testing, 2026-12-01: findings and fixes

Lila used the running site and reported these problems and requests (sections 1 to 4 first, then 5 to 7). Each is recorded with its cause, the change, and the evidence.
Live outputs: `results/feedback-fixes-*.json` (run with `npm run live:feedback`). Automated tests: `npm test` (81 passing when this was written; 83 now).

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

## 5. Some items never got a description

- **Report:** "sometimes if you put something in, it doesn't populate a description, and I don't get why."
- **Diagnosis (live, 20 realistic food, place and other items):** 18 got a description. One was a rate-limit error from the free Gemini tier (the 20th call in a quick burst), and one was a truly personal item ("my grandma's kitchen") that Palate rightly declined. The bigger cause: items matched in a catalog (movie, show, song, artist, book) never got a description at all, only creator and year.
- **Fix:** matched items now get an AI-written description too, using the catalog creator and year to describe the right thing (the 1995 *Heat*). The text is also sent to the model when building the profile and recommendations, so it has more to go on. If a description is missing for any reason, the item shows an **Add description** button, and a failure always says why (busy, rate limit, or not recognized) instead of staying silent.
- **Evidence:** live check in the browser: a matched book got its description a few seconds after it was added; with the describe call forced to fail, the message named the reason and the Add description button wrote it on retry. Automated tests cover the new fields and prompts.
- **Limit:** each added item can cost one extra Gemini call, which counts against the free quota.
- **A reported case, "united states of america", reproduced and fixed.** It was described on one try and declined on the next, for both "place" and "other." Cause: my prompt told the model to decline anything "too vague," and a whole country sometimes counted as too vague, so the same input gave different answers. The message ("Palate isn't sure what that is") was also wrong for a country. Fix: the prompt now says broad things (countries, cities, cuisines, genres, seasons, hobbies) should be described and that "not recognized" is only for names the model genuinely does not know; a decline is tried once more before it is believed; and the message now says Palate couldn't write one this time and to try again or write your own. Evidence: before the fix, 1 of 2 tries per category described it; after, 12 of 12 tries for the exact input (as place and as other), and 9 of 9 for "Italy," "jazz" and "summer." A random made-up name is still declined.

## 6. The same picks showed up at all three slider stops

- **Report:** the same show appeared at every level; wanted completely unique recommendations each time the slider moves.
- **Cause:** each request was independent, so nothing stopped a pick from coming back at another stop.
- **Fix:** the page remembers what it has shown for the current list and category and sends that list with each request. The prompt tells the model not to repeat those titles or their creators, and the check rejects any repeat (retrying with the reason). On the final try a conflicting pick is dropped instead of failing the whole set, as long as at least two good picks remain. The list resets when the list or profile changes. Asking at the same stop again also gives new picks.
- **Evidence:** live, three categories, each moved through stops 0, 50, 100 and then 0 again: 33 picks, 0 repeated titles (`npm run live:unique`, saved in `results/unique-across-slider-*.json`). The same test in the browser UI (movies): 12 picks, 12 unique. One run before the last-try rule errored when the model kept suggesting the TV version of a book already in the list; that case now returns the remaining good picks.
- **Limit:** a set can come back with 2 picks instead of 3 when the model runs out of fresh, verifiable ones.

## 7. Clear all, and keeping a list between visits

- **Request:** a way to clear everything, and a way to remember the inputs, either with an ID or by downloading and re-uploading the list.
- **Decision:** I did not build an ID or saved account, because it needs a database on a server, which is a new decision about storage, hosting and other people's data. Instead, the list is still saved in the browser, and the page now has **Download my list** (a small JSON file), **Upload a list** (merges without duplicates, checks every item on the server, keeps at most 30), and **Clear all** (asks first).
- **Evidence (browser):** download produced `palate-tastes.json` with descriptions included; Clear all emptied the list (and declined cleanly when cancelled); uploading restored both items with their descriptions; uploading the same file again added 0 and reported 2 already present; a text file and a wrong-shaped file each gave a plain message. Automated tests cover the import endpoint (valid, wrapped or plain array, skipped items, rejects, the 30 cap).
- **Limit:** the file is not encrypted and holds whatever descriptions were written, so it should be treated like the list itself.
