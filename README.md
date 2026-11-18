# Palate

*AI 1010 final project proposal: Lila Peck*

## The ambition

Every app I use knows one slice of my taste. Spotify knows my music, Netflix knows my shows, and Goodreads knows my books. But my taste isn't split up like that. The same thing that makes me love a certain album is probably why I like a certain movie, city, or coffee shop. **Palate** is a website where anyone can drop in the things they love, from any category, and get recommendations based on their *whole* taste, with an explanation of why each one fits.

You type in things like *Clairo*, *The Social Network*, *Normal People*, matcha, Copenhagen, and rainy days. Palate figures out the less obvious thread connecting them, something like *"intimate, understated, a little nostalgic, makes ordinary life feel cinematic"*, and turns that into a **taste profile**. Then you choose what you want (a movie, a book, an artist, a place, food, or something random) and it recommends things that fit the profile, not just things similar to one item.

It's for people like me, who have a strong sense of what they like but find that recommendation algorithms keep feeding them more of the same. **The stretch** is getting AI to recommend something *outside* what you already consume and still explain the hidden connection convincingly. A "surprise me" slider lets you move from *familiar* (almost guaranteed to like it) to *unexpected* (take a risk).

## The opportunity

Before generative AI, linking a song to a city to a novel would have needed hand-built tags for everything. A language model can read a mixed list and reason about mood, style, and era across categories, then put that reasoning into words. What I bring is my own taste as the first test case, and the judgment to say whether a recommendation actually feels like *me* or is just generic "indie aesthetic" filler.

## The approach

A **web app** that anyone with the link can use, built with Claude's help:

1. **Add your tastes.** Type an item and tag it (movie, TV show, song, artist, book, place, food, other). Palate checks it against existing databases so it knows *which* thing you mean. Free lookup services like the iTunes Search API or TMDB cover music, movies, and TV, and Open Library covers books. If it can't find the item, it says so and lets you add a short description yourself.
2. **Build the taste profile.** Claude reads the full set and describes the qualities that connect them.
3. **Get recommendations.** Pick a category and a spot on the familiar ↔ unexpected slider, and get a few recommendations, each with a "why this fits you."
4. **Memory.** Palate remembers your tastes and your 👍/👎 on recommendations, so the profile improves over time.

Later, if there's time: a visual map of your tastes with lines showing the connections, a "blend" mode that finds something two friends would both like, and optional imports, such as connecting Spotify or uploading a Letterboxd, Goodreads, or Netflix history export, so you don't have to type everything in.

**Early test:** before building most of the interface, run my own list through the profile + recommendation step and see whether the "unexpected" picks are actually interesting and the explanations hold up.

## The evidence

- **Success looks like:** given a mixed list, the profile describes something real rather than vague praise. I like most of the "familiar" recommendations, and at least some of the "unexpected" ones are things I wouldn't have found but am glad to see, with explanations I find convincing. Typed items are recognized correctly, and unknown ones are handled gracefully.
- **Comparison:** the same request to plain Claude ("recommend me a book, I like X, Y, Z") without Palate's taste profile and structure. I'll also look at what a single-category recommender suggests for the same inputs.
- **A case that could expose weakness:** a list with little in common (e.g. horror movies, jazz, Tokyo, streetwear), where the model may invent a connection that isn't there. Another is an ambiguous or obscure item it can't look up. I also want to test whether the "unexpected" end really is different or just relabels the familiar picks.
- **Who judges:** me, and a few friends trying it with their own lists.

## Time

About 3 weeks until December 11, at roughly 8 hours a week.

## Questions for the consult

1. **Letting other people use it:** if I put it online, every visitor's request costs money through my Claude API key. What's a sensible way to handle that for a class project (a usage limit, a shared course key, or a demo with a few test users)?
2. **Memory:** is saving tastes in the browser enough, or do I need real user accounts?
3. **Scope:** with ~24 hours, should I push for the surprise slider or the visual taste map first?
4. **Evaluating "taste":** how do I test whether recommendations are *good* when quality is subjective?
