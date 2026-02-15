# Vectour: Design Document

**Date:** 2026-02-14
**Status:** Approved

## What It Is

A semantic word-guessing game where you navigate a topographic landscape of word embeddings to find a hidden target word. Each guess reveals terrain on a contour map, showing how semantically close you are. You are the optimizer — doing gradient descent by hand.

## The Problem It Solves

Existing semantic word games (Semantle, SemanticDrift) give you a single number after each guess — a similarity score. This creates three UX problems:

1. **No sense of direction** — you know you're far away but not which way to go.
2. **No spatial context** — guesses feel isolated from each other; you can't see relationships.
3. **The numbers are meaningless** — 0.43 vs 0.51 doesn't build intuition.

Vectour addresses all three by visualizing the embedding space as a navigable contour map.

## Core Game Loop

1. Game selects a random target word from the vocabulary.
2. The map starts fully dark (fog of war).
3. Player types a word.
4. The map animates: the guess appears as a pin at its position in semantic space. Terrain is revealed in a radius around it. Contour lines show elevation (cosine similarity to target). Blue = cold/far, red = hot/close.
5. With each guess, more terrain is revealed. Clusters of related words become visible, ridges between semantic neighborhoods appear, and (hopefully) a valley pulls the player toward the answer.
6. Player wins by guessing the exact target word.
7. Score = number of guesses taken.

## The Landscape Metaphor

The game board is a 2D projection (via UMAP) of the embedding space. For each game:

- Every vocabulary word has a fixed 2D position (pre-computed via UMAP).
- "Height" at each word's position = cosine similarity to the target word.
- A smooth contour surface is interpolated from these points.
- The full terrain exists but is hidden under fog of war.
- Each guess reveals terrain in a radius around the guess's position.

This maps directly to the loss landscape metaphor from ML training:
- The target word is the **global minimum**.
- Clusters of related words that score well but aren't the answer are **local minima**.
- The player can visually see when they're stuck in a basin and need to explore elsewhere.

## Visualization Details

**Main view:** Top-down contour map.
- Contour lines with color gradient (cold blues -> warm oranges -> deep reds near target).
- Fog of war that dissolves smoothly around each guess.
- Pins marking guesses, labeled with the word and similarity score.
- Pan and zoom navigation (pinch on mobile).
- Reveal radius scales with similarity — good guesses reveal more terrain.

**Below the map:**
- Input field for typing guesses (with autocomplete from vocabulary).
- Guess list showing history sorted by similarity.
- Guess counter.

## Data Pipeline (Offline Pre-Computation)

Using Python + sentence-transformers (leveraging existing setup from ~/claude-code/semantle_clone/):

1. Curate ~5000-8000 common English words.
2. Compute embeddings with `all-MiniLM-L6-v2`.
3. Run UMAP to get 2D coordinates for all vocabulary words.
4. Package as optimized static files (compressed JSON or binary).

Cosine similarity between any guess and the target is computed client-side at runtime (cheap operation on pre-computed embedding vectors).

## Contour Surface Generation

- Every vocab word has a 2D position (from UMAP) and a height (cosine similarity to target).
- Interpolate between points to create a smooth surface (RBF interpolation on a grid).
- Render contour lines from the interpolated grid.
- Computed once per game at start (only the target changes between games).

## Tech Stack

- **Frontend:** Vanilla HTML/CSS/JS + Canvas 2D (or WebGL if performance demands it).
- **Build:** Vite.
- **Rendering:** Canvas for contour map with smooth animations.
- **PWA:** Service worker + manifest for offline capability and phone installation.
- **Pre-computation:** Python scripts using sentence-transformers, UMAP, numpy.

## Why PWA

- Fast: all data is local, zero network calls during gameplay.
- Offline: works without internet after first load.
- Phone-friendly: installable on iOS/Android, no App Store needed.
- Pre-computed vocabulary data is ~5-15MB (acceptable for a one-time cache).

## Scope: v1

**Included:**
- Working contour map with fog of war
- Guess input with autocomplete
- Animated terrain reveal on each guess
- Pan/zoom navigation (touch-friendly)
- Guess history panel
- PWA (installable, offline)
- Free play mode (random target word each game)

**Deferred:**
- Daily puzzle mode (same word for everyone each day)
- Gradient hint arrows
- Named regions ("you're exploring the Animal Kingdom plateau")
- 3D surface view toggle
- Multiplayer / competitive mode
- Shareable results (Wordle-style grid)

## Project Location

- Repository: `~/vectour/`
- Deployment: `vectour.jayro.ai` (when ready)
- Pattern matches existing project: `~/jenny-website/` -> `hijenny.jayro.ai`
