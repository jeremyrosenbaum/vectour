# CLAUDE.md — Vectour

## What This Is

A semantic word-guessing game where you navigate a topographic contour map of word embedding space to find a hidden target word. You are the optimizer — doing gradient descent by hand.

The approved design doc is at `docs/plans/2026-02-14-vectour-design.md`. Read it before doing anything.

## Status

- Design: approved
- Implementation plan: not yet written. Next step is to create one (use the `writing-plans` skill if available).

## Key Design Decisions (Already Made)

- **Name:** Vectour (a tour through vector space)
- **v1 scope:** Core game + contour map + fog of war + free play mode. No daily puzzle, no multiplayer, no 3D view yet.
- **Tech:** Vanilla HTML/CSS/JS, Vite, Canvas 2D, PWA for offline/phone support.
- **Data approach:** Pre-compute everything offline (embeddings + UMAP 2D coords for ~5000-8000 words), ship as static data. Pure frontend game, no server needed during gameplay.
- **Embedding model:** `all-MiniLM-L6-v2` (sentence-transformers). There's an existing Python project at `~/claude-code/semantle_clone/` that already uses this model and has a curated vocabulary — use it as reference.
- **Deployment target:** `vectour.jayro.ai` (when ready)

## Context

Jeremy is a backend/infra engineer who has never written CSS. He builds things with Claude Code. He built a website for a friend at `~/jenny-website/` (deployed at `hijenny.jayro.ai`) and is now building more projects to eventually showcase on `jayro.ai`.

The existing semantle clone at `~/claude-code/semantle_clone/` is a working Python CLI with sentence-transformer embeddings, GPU acceleration (RTX 4090 available), UMAP/t-SNE visualization, and a curated vocabulary of ~422 words. It's useful reference but the vocabulary needs to be much larger (5000-8000 words) and the game concept is fundamentally different (contour map navigation vs. guess-and-see-a-number).

## Voice / Vibe

Jeremy's style is direct, honest, self-deprecating about his frontend skills. No AI slop, no motivational poster copy. See `~/jenny-website/CLAUDE.md` for detailed voice guidelines if you need to write any copy.

## Creative Direction Notes (Claude's Mental Model — Needs Discussion)

These are ideas and instincts that came out of the initial brainstorming session. They haven't been formally approved or designed — they're vibes, not specs. Discuss with Jeremy before treating any of this as decided.

### Visual Aesthetic: Probe Telemetry

The name "Vectour" came from Jeremy wanting a sci-fi flavor with wordplay. The visual direction that feels most natural for the contour map + fog of war concept is something like **deep space probe telemetry** or **submarine sonar**: dark background, glowing contour lines, the feel of a ship's scanning display mapping unknown terrain. Each guess is a probe you're dropping onto an unexplored surface.

This framing makes the fog of war feel like a natural part of the world ("unscanned territory") rather than an arbitrary game mechanic. It also gives a coherent answer to every visual question — line weight, color palette, typography, animations — all flow from "what would this look like on a scanning display?"

Other aesthetics could work (military topo map, minimalist, artistic/watercolor) but the sci-fi angle aligns with the name and Jeremy's instincts.

### Sound Design

Not discussed in detail, but the concept is begging for audio. Ideas:

- Sonar ping / probe signal when a guess reveals terrain
- A low ambient tone that shifts pitch as similarity changes (higher pitch = closer to target)
- Subtle "signal acquired" audio cue when you enter a hot zone
- The contour map + fog of war aesthetic maps naturally to submarine radar or deep space telemetry sounds

Even minimal, subtle audio feedback would make the game feel dramatically more alive. The vibe is "instruments reading back data," not "game sound effects."

### The Visual "Aha Moment"

This is maybe the core reason Vectour is worth building rather than being just another Semantle clone. In Semantle, the exciting moment is watching a number jump from 0.3 to 0.7. In Vectour, that moment is **seeing the terrain drop into a deep valley** — you visually recognize "it's somewhere in here." That experience is fundamentally more satisfying than reading a number, and it's what the entire visualization needs to be designed around. If the contour map doesn't deliver that moment clearly and viscerally, the game fails regardless of how pretty it looks.

### Out-of-Vocabulary UX

With 5000-8000 words, players will regularly type words that aren't in the vocabulary. How this feels matters a lot. Options:

- **Frustrating:** "Word not found. Try again." (Don't do this.)
- **Interesting (fits sci-fi framing):** Show a ghosted/dimmed pin with no terrain reveal — "you probed there but got no signal return." The word exists in the input history but didn't map to the known space.
- **Helpful:** Suggest similar words that ARE in the vocabulary. ("Did you mean...?")

The out-of-vocab experience should feel like part of the game world, not a system error.

### Mobile-First Design

Jeremy specifically mentioned wanting this playable on a phone, possibly without internet. Worth designing for mobile first and letting desktop be the "responsive up" version rather than the other way around. The natural mobile layout is:

- Contour map taking most of the screen, with pinch-to-zoom and pan
- Text input anchored at the bottom
- Guess history as a collapsible panel or drawer

Desktop gets more room for the guess history panel beside the map, but the map interaction should be designed for touch first.

### The Strategic Depth (Why This Isn't Just Prettier Semantle)

The contour map doesn't just make the game prettier — it fundamentally changes the *strategy*. In Semantle, your only move is "guess a word and hope the number goes up." In Vectour, you can develop actual spatial reasoning:

- "I've mapped out this whole basin of water-related words and the target clearly isn't here — I need to jump somewhere completely different."
- "There's a ridge between these two clusters — the target might be on the other side."
- "My last three guesses are all in the same valley but none of them are the word — it must be a deeper point in this basin."

Players are learning to think in semantic neighborhoods without realizing it. The game implicitly teaches word embeddings, dimensionality reduction, and optimization. "I learned what UMAP is by playing a word game" is a great story.

### Reveal Radius Scaling

The design doc mentions that reveal radius scales with similarity — good guesses reveal more terrain. This has real game feel implications:

- **Virtuous cycle:** As you get closer, you see more, which helps you get even closer. Satisfying.
- **Early game tension:** Cold guesses in unfamiliar territory reveal very little. Could feel frustrating or could feel like "probing in the dark" (fitting the aesthetic).
- **Tuning matters:** The min/max reveal radius and the similarity-to-radius curve will significantly affect how the game feels. Too generous = no fog of war challenge. Too stingy = tedious early game.

This needs playtesting to get right. Start with something reasonable and iterate.

## Deployment

This project deploys automatically via GitHub Actions when changes are pushed to `main`.

- **Type:** Amplify static site
- **Subdomain:** vectour.jayro.ai
- **Amplify App ID:** d442n7slrn2xz
- **Region:** us-east-1
- **CI/CD:** Push to `main` triggers `.github/workflows/deploy.yml`, which calls a reusable workflow from `jayro-infra`
- **Branch workflow:** Use feature branches for development. Merge to `main` to deploy.
- **Infra changes:** Managed in [jayro-infra](https://github.com/jeremyrosenbaum/jayro-infra)

Deployment is handled by CI/CD — there is no manual deploy script.
