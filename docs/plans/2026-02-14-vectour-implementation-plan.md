# Vectour Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a semantic word-guessing game where players navigate a topographic contour map of word embedding space to find a hidden target word.

**Architecture:** Pure frontend PWA with pre-computed data. Python pipeline generates vocabulary embeddings + UMAP 2D coordinates offline; the web app loads compressed binary data, computes per-game similarity at runtime, renders contour map with fog of war on Canvas 2D. Mobile-first, no server needed during gameplay.

**Tech Stack:** Vite + vanilla JS, Canvas 2D, Vitest, Python (sentence-transformers, UMAP, scikit-learn), PWA (service worker + manifest).

**Key decisions:**
- 15-20k word vocabulary (using `wordfreq` Python library for frequency-based curation)
- PCA 384→64 dims for embedding compression (~2-3 MB gzipped)
- Binary Float32 format for data files (not JSON)
- IDW interpolation + marching squares for contour generation
- Mobile-first responsive design
- Out-of-vocab words: ghosted pin with no terrain reveal ("no signal return")

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `src/main.js`, `src/style.css`, `.gitignore`
- Create: `data-pipeline/requirements.txt`

**Step 1: Initialize npm project and install dependencies**

```bash
cd ~/vectour
npm init -y
npm install -D vite vitest
```

**Step 2: Create vite.config.js**

```js
import { defineConfig } from 'vite';
export default defineConfig({
  root: '.',
  publicDir: 'public',
  build: { outDir: 'dist' },
  test: { environment: 'jsdom' }
});
```

**Step 3: Create index.html shell (mobile-first)**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>Vectour</title>
  <link rel="stylesheet" href="/src/style.css">
</head>
<body>
  <div id="app">
    <canvas id="map"></canvas>
    <div id="ui">
      <div id="guess-history"></div>
      <div id="input-bar">
        <input type="text" id="guess-input" placeholder="Type a word..." autocomplete="off" autocapitalize="none" />
      </div>
    </div>
  </div>
  <script type="module" src="/src/main.js"></script>
</body>
</html>
```

**Step 4: Create minimal src/style.css and src/main.js**

**Step 5: Create .gitignore**

```
node_modules/
dist/
public/data/*.bin
public/data/*.json
data-pipeline/__pycache__/
data-pipeline/.venv/
*.pyc
```

**Step 6: Create data-pipeline/requirements.txt**

```
sentence-transformers>=3.0.0
torch>=2.0.0
numpy>=1.24.0
scikit-learn>=1.3.0
umap-learn>=0.5.6
wordfreq>=3.0.0
```

**Step 7: Add npm scripts to package.json**

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

**Step 8: Verify dev server starts**

```bash
npx vite --host
```

**Step 9: Commit**

---

### Task 2: Data Pipeline — Vocabulary Curation

**Files:**
- Create: `data-pipeline/build_vocab.py`
- Create: `data-pipeline/profanity_filter.txt` (minimal blocklist)

**Step 1: Write vocabulary curation script**

Uses `wordfreq` to get top ~20k English words by frequency, then filters:
- ASCII letters only (no hyphens, apostrophes, numbers)
- Length 3-12 characters
- Frequency rank threshold (top 25k from `wordfreq`, filtered down)
- No profanity (basic blocklist)
- Lowercase only

```python
from wordfreq import top_n_list, zipf_frequency

def build_vocab(target_size=18000, max_candidates=30000):
    candidates = top_n_list('en', max_candidates)
    words = []
    for w in candidates:
        if not w.isalpha(): continue
        if not w.isascii(): continue
        if len(w) < 3 or len(w) > 12: continue
        if w in PROFANITY_SET: continue
        words.append(w)
        if len(words) >= target_size: break
    return words
```

**Step 2: Run it, verify output**

```bash
cd ~/vectour/data-pipeline
python build_vocab.py
# Should print word count and sample words
```

Expected: ~18,000 words saved to `output/vocab.txt`

**Step 3: Commit**

---

### Task 3: Data Pipeline — Embeddings, PCA, UMAP, Export

**Files:**
- Create: `data-pipeline/generate_data.py`
- Output: `public/data/meta.json`, `public/data/embeddings.bin`, `public/data/coords.bin`

**Step 1: Write the data generation script**

This is the heavy script. It:
1. Loads vocabulary from Task 2
2. Generates 384-dim embeddings with `all-MiniLM-L6-v2` (GPU)
3. Fits PCA to reduce 384→64 dims
4. Validates cosine similarity preservation (sample pairs, report correlation)
5. Runs UMAP on full 384-dim embeddings for 2D coordinates
6. Exports binary files

```python
# Pseudocode for the key parts:

# Embeddings
model = SentenceTransformer('all-MiniLM-L6-v2', device='cuda')
embeddings_384 = model.encode(words, batch_size=256, show_progress_bar=True)

# PCA reduction
pca = PCA(n_components=64)
embeddings_64 = pca.fit_transform(embeddings_384)

# Normalize for cosine similarity (so dot product = cosine sim)
norms = np.linalg.norm(embeddings_64, axis=1, keepdims=True)
embeddings_64_normed = embeddings_64 / norms

# UMAP (on original 384-dim for best layout quality)
reducer = umap.UMAP(n_components=2, n_neighbors=15, min_dist=0.1, random_state=42)
coords_2d = reducer.fit_transform(embeddings_384)

# Validate: sample 1000 word pairs, compare cosine sim in 384 vs 64 dims
# Report Pearson correlation (should be >0.95)

# Export
# meta.json: { "words": [...], "embeddingDim": 64, "count": N, bounds }
# embeddings.bin: Float32Array, row-major, N * 64 floats
# coords.bin: Float32Array, interleaved x,y, N * 2 floats
```

**Step 2: Run on GPU**

```bash
python generate_data.py
# Takes ~1-2 min on RTX 4090 for 18k words
```

**Step 3: Verify output files exist and sizes are reasonable**

- `meta.json`: ~500KB (word list)
- `embeddings.bin`: ~4.5MB raw (18k * 64 * 4)
- `coords.bin`: ~144KB raw (18k * 2 * 4)

**Step 4: Commit** (commit the scripts, NOT the generated binary data)

---

### Task 4: Data Loading Module

**Files:**
- Create: `src/data.js`
- Create: `tests/data.test.js`

**Step 1: Write failing tests**

```js
// tests/data.test.js
import { describe, it, expect } from 'vitest';
import { cosineSimilarity, dotProduct } from '../src/data.js';

describe('cosineSimilarity', () => {
  it('returns 1 for identical unit vectors', () => {
    const v = new Float32Array([1, 0, 0]);
    expect(cosineSimilarity(v, v)).toBeCloseTo(1.0);
  });
  it('returns 0 for orthogonal vectors', () => {
    const a = new Float32Array([1, 0]);
    const b = new Float32Array([0, 1]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(0.0);
  });
});

describe('dotProduct (pre-normalized)', () => {
  it('equals cosine similarity for unit vectors', () => {
    const a = new Float32Array([0.6, 0.8]);
    const b = new Float32Array([0.8, 0.6]);
    expect(dotProduct(a, b)).toBeCloseTo(0.6*0.8 + 0.8*0.6);
  });
});
```

**Step 2: Implement src/data.js**

Core functions:
- `loadGameData()` — fetch and parse meta.json + binary files
- `cosineSimilarity(a, b)` — standard cosine sim
- `dotProduct(a, b)` — for pre-normalized embeddings (fast path)
- `getEmbedding(wordIndex)` — slice into the embedding Float32Array
- `getCoords(wordIndex)` — get UMAP x,y for a word
- `wordToIndex` / `indexToWord` — lookup maps built from meta.json

Since embeddings are pre-normalized in the pipeline, `dotProduct` is the fast path for similarity during gameplay.

**Step 3: Run tests**

```bash
npx vitest run
```

**Step 4: Commit**

---

### Task 5: Game Engine

**Files:**
- Create: `src/game.js`
- Create: `tests/game.test.js`

**Step 1: Write failing tests**

```js
describe('GameEngine', () => {
  it('selects a random target word', ...);
  it('processes a guess and returns similarity', ...);
  it('detects win when target is guessed', ...);
  it('tracks guess history', ...);
  it('computes all-word similarities for contour generation', ...);
  it('handles out-of-vocabulary words', ...);
  it('computes reveal radius from similarity', ...);
});
```

**Step 2: Implement src/game.js**

```js
export class GameEngine {
  constructor(gameData) { ... }

  newGame(targetIndex = null) {
    // Pick random target (or use provided index)
    // Compute similarities: dot product of target embedding vs ALL embeddings
    // This is the "height map" for contour generation
    // Store as Float32Array of length N
  }

  guess(word) {
    // Look up word in vocabulary
    // If not found: return { word, inVocab: false }
    // If found: return { word, inVocab: true, similarity, rank, x, y, revealRadius }
    // Add to guess history
  }

  get isWon() { return this.guesses.some(g => g.wordIndex === this.targetIndex); }
  get guessCount() { return this.guesses.length; }

  // Reveal radius: lerp between minRadius and maxRadius based on similarity
  getRevealRadius(similarity) {
    const MIN_RADIUS = 0.03;  // fraction of map extent
    const MAX_RADIUS = 0.15;
    const t = Math.max(0, (similarity - 0.1) / 0.6); // remap 0.1-0.7 → 0-1
    return MIN_RADIUS + t * (MAX_RADIUS - MIN_RADIUS);
  }
}
```

**Step 3: Run tests, verify pass**

**Step 4: Commit**

---

### Task 6: Contour Surface Generation

**Files:**
- Create: `src/contour.js`
- Create: `tests/contour.test.js`

This is the most algorithmic task. Two parts: grid interpolation and marching squares.

**Step 1: Write failing tests**

```js
describe('interpolateGrid', () => {
  it('returns a grid of interpolated values from scattered points', ...);
  it('values near a point closely match that point value', ...);
});

describe('marchingSquares', () => {
  it('generates line segments for a simple threshold', ...);
  it('returns empty array for uniform grid', ...);
  it('handles saddle points', ...);
});
```

**Step 2: Implement grid interpolation (IDW)**

```js
export function interpolateGrid(points, values, gridSize, bounds) {
  // points: [[x,y], ...], values: Float32Array, gridSize: number
  // Returns: Float32Array of gridSize*gridSize
  // Uses Inverse Distance Weighting with spatial bucketing for speed
  // For each grid cell, find nearby points (within radius), weight by 1/d²
}
```

Key implementation details:
- Spatial index: divide bounds into buckets, assign points to buckets
- For each grid cell, check surrounding buckets for nearby points
- IDW with k=20 nearest neighbors, power=2
- Grid size: 200x200 (40k cells) is a good balance

**Step 3: Implement marching squares**

```js
export function marchingSquares(grid, gridSize, threshold) {
  // Returns array of line segments: [[x1,y1,x2,y2], ...]
  // Standard marching squares with linear interpolation along edges
}

export function generateContours(grid, gridSize, levels) {
  // Generate contour lines at multiple threshold levels
  // Returns: [{ level, segments: [[x1,y1,x2,y2], ...] }, ...]
}
```

**Step 4: Run tests, verify pass**

**Step 5: Commit**

---

### Task 7: Canvas Map Renderer

**Files:**
- Create: `src/renderer.js`

**Step 1: Implement base canvas renderer**

```js
export class MapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = window.devicePixelRatio || 1;
    // Transform state for pan/zoom
    this.offsetX = 0;
    this.offsetY = 0;
    this.scale = 1;
  }

  resize() {
    // Set canvas size to fill container, accounting for DPR
  }

  render(contours, fog, guesses) {
    // Clear
    // Apply transform (pan/zoom)
    // Draw contour lines with color mapping
    // Draw fog overlay
    // Draw guess pins
  }

  // Color mapping: similarity level → color
  // Blue (cold/far) → Orange → Red (hot/close)
  levelToColor(level) { ... }
}
```

**Step 2: Implement contour line drawing**

- Draw each contour level as paths with appropriate color and line width
- Thicker lines for major levels (e.g., every 0.1), thinner for minor (every 0.05)
- Color gradient: blue (#1a3a5c) at 0.0 → orange (#e8721c) at 0.5 → red (#c41e3a) at 0.8+

**Step 3: Manual test — verify contour lines render with test data**

```bash
npm run dev
# Open browser, should see colored contour lines
```

**Step 4: Commit**

---

### Task 8: Fog of War

**Files:**
- Create: `src/fog.js`

**Step 1: Implement fog mask**

```js
export class FogOfWar {
  constructor(gridSize) {
    // Fog mask: 0 = fully fogged, 1 = fully revealed
    this.mask = new Float32Array(gridSize * gridSize);
    this.gridSize = gridSize;
  }

  reveal(x, y, radius) {
    // Punch a smooth hole in the fog at (x, y) with given radius
    // Use smooth falloff (e.g., smoothstep or gaussian)
    // Fog is one-way: never re-fog revealed areas (max with existing mask)
  }

  // Render fog as a dark overlay on the canvas
  renderToCanvas(ctx, bounds, canvasWidth, canvasHeight) {
    // Create an offscreen canvas with the fog mask
    // Use globalCompositeOperation to mask the contour layer
  }
}
```

**Step 2: Integrate fog into renderer**

- Renderer draws contours to an offscreen canvas
- Fog mask is applied as alpha to reveal only exposed areas
- Background (fogged area) is dark (#0a0e17 or similar)

**Step 3: Manual test — guess a word, verify terrain reveals around it**

**Step 4: Commit**

---

### Task 9: Map Interaction (Pan/Zoom/Touch)

**Files:**
- Modify: `src/renderer.js` (add interaction handling)
- Create: `src/interaction.js`

**Step 1: Implement pan and zoom**

```js
export class MapInteraction {
  constructor(canvas, renderer) {
    // Mouse: drag to pan, wheel to zoom
    // Touch: single finger drag to pan, pinch to zoom
    this.setupMouseEvents();
    this.setupTouchEvents();
  }

  setupMouseEvents() {
    // mousedown → start pan
    // mousemove → update pan offset
    // mouseup → end pan
    // wheel → zoom toward cursor position
  }

  setupTouchEvents() {
    // Single touch → pan
    // Two touches → pinch zoom
    // Track touch identifiers for reliable gesture detection
  }
}
```

**Step 2: Implement smooth zoom toward cursor/pinch center**

Zoom should center on the point under the cursor/fingers, not the canvas center.

**Step 3: Manual test on phone (via vite --host)**

**Step 4: Commit**

---

### Task 10: UI — Input, Autocomplete, Guess History

**Files:**
- Modify: `index.html`
- Modify: `src/style.css`
- Create: `src/ui.js`

**Step 1: Implement mobile-first layout**

```
┌──────────────────────┐
│                      │
│    Canvas Map        │
│    (fills screen)    │
│                      │
│                      │
├──────────────────────┤
│  [Guess history]     │  ← collapsible drawer
├──────────────────────┤
│  [input field]  [⏎]  │  ← anchored at bottom
└──────────────────────┘
```

- Map takes all available vertical space
- Input bar is always visible at the bottom
- Guess history is a drawer that slides up from above the input
- On desktop: history panel can sit beside the map

**Step 2: Implement autocomplete**

```js
// Trie or prefix-filtered search from vocabulary
// Show top 5-8 suggestions as user types
// Tap/click suggestion to submit guess
// Only show after 2+ characters typed
```

**Step 3: Implement guess history list**

- Each guess shows: word, similarity score, color-coded
- Sorted by similarity (best first)
- Tap a guess to center map on its pin

**Step 4: Commit**

---

### Task 11: Guess Pins and Labels

**Files:**
- Modify: `src/renderer.js`

**Step 1: Draw guess pins on the map**

- Small circle at the guess's UMAP position
- Color matches similarity (same blue→red gradient)
- Label with the word (readable at current zoom)
- Most recent guess has a subtle pulse/glow animation

**Step 2: Out-of-vocabulary handling**

- OOV guesses: show a ghosted/dimmed pin at map center (or random position)
- No terrain reveal
- Different visual treatment: dashed outline, faded color
- Tooltip: "Word not in scanner database"

**Step 3: Commit**

---

### Task 12: Game Flow

**Files:**
- Modify: `src/main.js` (wire everything together)
- Create: `src/app.js` (top-level app controller)

**Step 1: Wire up the full game loop**

```js
// app.js
export class App {
  async init() {
    this.data = await loadGameData();
    this.game = new GameEngine(this.data);
    this.contour = new ContourGenerator();
    this.fog = new FogOfWar(GRID_SIZE);
    this.renderer = new MapRenderer(canvas);
    this.interaction = new MapInteraction(canvas, this.renderer);
    this.ui = new UI();

    this.newGame();
  }

  newGame() {
    this.game.newGame();
    this.fog.reset();
    // Compute contour grid from game.similarities + data.coords
    this.grid = interpolateGrid(...);
    this.contours = generateContours(this.grid, ...);
    this.renderer.render(this.contours, this.fog, []);
  }

  onGuess(word) {
    const result = this.game.guess(word);
    if (result.inVocab) {
      this.fog.reveal(result.x, result.y, result.revealRadius);
    }
    this.renderer.render(this.contours, this.fog, this.game.guesses);
    this.ui.updateHistory(this.game.guesses);
    if (this.game.isWon) this.showWinScreen();
  }
}
```

**Step 2: Win screen**

- Simple overlay: "Found it! [word] in N guesses"
- "New Game" button
- Keep map visible underneath (player can admire the fully revealed terrain)

**Step 3: New game button (always accessible)**

**Step 4: Loading state**

- Show loading indicator while fetching data files (~2-3 MB)
- "Initializing scanner..." (fits sci-fi vibe)

**Step 5: Commit**

---

### Task 13: PWA Setup

**Files:**
- Create: `public/manifest.json`
- Create: `src/sw.js`
- Modify: `index.html` (link manifest, register SW)

**Step 1: Create manifest.json**

```json
{
  "name": "Vectour",
  "short_name": "Vectour",
  "description": "Navigate word space. Find the target.",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#0a0e17",
  "theme_color": "#0a0e17",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

**Step 2: Create service worker**

Cache strategy: cache-first for data files (they rarely change), network-first for HTML/JS/CSS (for updates).

```js
const CACHE_NAME = 'vectour-v1';
const DATA_FILES = ['/data/meta.json', '/data/embeddings.bin', '/data/coords.bin'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(DATA_FILES))
  );
});

self.addEventListener('fetch', (event) => {
  // Cache-first for data files, network-first for everything else
});
```

**Step 3: Register service worker in index.html**

**Step 4: Generate placeholder PWA icons** (simple SVG-based)

**Step 5: Test with Lighthouse**

```bash
npm run build && npx vite preview
# Run Lighthouse PWA audit in Chrome DevTools
```

**Step 6: Commit**

---

## Execution Order & Dependencies

```
Task 1 (scaffolding)
  ├→ Task 2 (vocab) → Task 3 (embeddings/export)
  └→ Task 4 (data loading, JS) → Task 5 (game engine)
                                    ↓
                               Task 6 (contours) → Task 7 (renderer) → Task 8 (fog)
                                                                          ↓
                                                                     Task 9 (interaction)
                                                                          ↓
                                                        Task 10 (UI) → Task 11 (pins)
                                                                          ↓
                                                                     Task 12 (game flow)
                                                                          ↓
                                                                     Task 13 (PWA)
```

Tasks 2-3 (Python pipeline) and Tasks 4-5 (JS engine) can run in parallel after Task 1.
