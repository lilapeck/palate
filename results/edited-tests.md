# Test assertions that were edited on purpose

CLAUDE.md says a failing test is never weakened, skipped or deleted to make it pass. Four existing assertions were changed anyway, each because the **behavior they described was deliberately changed after Lila's feedback**, not because the code failed them. Each is listed with the commit, what changed and why, so a reader can judge it. Source: `git show <commit> -- test/`.

| # | Commit | Before | After | Why |
| --- | --- | --- | --- | --- |
| 1 | 01b4a8e | `assert.match(sliderGuidance(50), /ADJACENT/)` | `assert.match(sliderGuidance(50), /A STEP FURTHER/)` | Lila asked for three clearly different slider stops. The middle band was rewritten and the word "adjacent" removed on purpose. |
| 2 | 58d68db | In `test/recommend.test.js` and `test/verify.test.js`, the `rec()` helpers gave every pick the same creator (`'Someone'`) | Creator is now unique per pick (`Maker of <title>`, `Author of <title>`) | A new rule requires three different creators per set. With the old helpers every test set would be rejected for a reason the test was not about. |
| 3 | 58d68db | Retry feedback asserted as `/could not be found as real books[\s\S]*"Either\/Or" \(book, Elliott Smith\)/` | Asserted as `/items to replace: "Either\/Or" \(book, Elliott Smith\)[\s\S]*not found as a real book/` | The feedback message sent to the model on retry was reworded (it now also covers same-creator replacements). The test still checks the same thing: the failed pick is named in the retry. |
| 4 | 01b4a8e | (none; a check that the three bands read differently was added) | `assert.match(sliderGuidance(50), /A STEP FURTHER/)` plus a check that the three bands read differently | This is an addition, not a loosening. Listed because it sits beside edit 1. |

What was **not** done: no test was skipped or deleted, and no acceptance criterion in SPEC.md was changed. The suite passes today (83 tests); I did not re-run it at each of these older commits.

Two honest caveats:
- Edits 1 and 3 changed a test's wording to match new code. That is a weaker kind of evidence than a test written first, and I am saying so here rather than hiding it.
- Edit 2 changed fixtures, so the old tests no longer cover "two picks by the same creator get through"; the new tests for that rule (same creator written two ways, artist plus their album, a creator revealed by the catalog) cover it instead.
