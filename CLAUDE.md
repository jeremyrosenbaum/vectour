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
