# Friend testing (informal), December 2026

**Source:** Lila's own account of what her friends told her. Not recorded verbatim, not blind, not rated on the SPEC scales. No names and no friends' lists are kept here or anywhere in the repository (the server stores nothing, and tastes stay in each person's browser).

**Who and how many:** about four friends tried the site.

**What they said (as Lila reported it):**
- All of them said the site was fun to use.
- On many occasions a recommendation was something they had **already consumed and liked**, so they thought Palate was very accurate.

**What led to a change:** Early testing returned the same picks when the slider moved from familiar to unexpected. That is what prompted the fix that stops the same result appearing twice (`results/user-testing-2026-12-01.md` §6, commit 1735ebf).

**How to read it (my interpretation, not the friends'):**
- It is a positive signal about *fit*: the picks matched real taste. It is weak evidence, because it is four people, self-reported, with no scores.
- It also points to a possible limit: Palate only avoids what is already in the person's list, so it can recommend things the person has already seen. "Already consumed and liked" shows accuracy but is not discovery. A list of what they have already consumed could be used to filter, but that is not built.
- It is **not** the friends' blind AC8 rating that SPEC §6 allowed for; friends did not rate Palate against plain Gemini.
