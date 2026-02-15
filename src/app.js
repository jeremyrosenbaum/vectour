/**
 * Main application controller for Vectour.
 * Wires together data loading, game engine, contour generation,
 * rendering, fog of war, interaction, and UI.
 */

import { loadGameData, getCoords } from './data.js';
import { GameEngine } from './game.js';
import { interpolateGrid, generateContours, defaultContourLevels } from './contour.js';
import { MapRenderer } from './renderer.js';
import { FogOfWar } from './fog.js';
import { MapInteraction } from './interaction.js';
import { UI } from './ui.js';

const GRID_SIZE = 200;

export class App {
  constructor() {
    this.data = null;
    this.game = null;
    this.renderer = null;
    this.fog = null;
    this.interaction = null;
    this.ui = null;
    this.contours = null;
    this._animFrame = null;
  }

  async init() {
    const canvas = document.getElementById('map');

    // Set up renderer first so we can show loading state
    this.renderer = new MapRenderer(canvas);

    // Handle window resize
    window.addEventListener('resize', () => {
      this.renderer.resize();
      this.requestRender();
    });

    // Load data
    this.data = await loadGameData();

    // Set up UI
    this.ui = new UI(this.data.words, (word) => this.onGuess(word));

    // Pad the coordinate bounds slightly for fog/grid margin
    const b = this.data.coordBounds;
    const padX = (b.xMax - b.xMin) * 0.05;
    const padY = (b.yMax - b.yMin) * 0.05;
    this.bounds = {
      xMin: b.xMin - padX,
      xMax: b.xMax + padX,
      yMin: b.yMin - padY,
      yMax: b.yMax + padY,
    };

    // Set up interaction
    this.interaction = new MapInteraction(canvas, this.renderer, () => {
      this.requestRender();
    });

    this.renderer.setWorldBounds(this.bounds);

    // Start first game
    this.newGame();
  }

  newGame() {
    this.ui.hideWin();
    this.ui.setInputEnabled(true);

    this.game = new GameEngine(this.data);
    this.game.newGame();

    // Build fog
    this.fog = new FogOfWar(GRID_SIZE, this.bounds);

    // Interpolate the similarity grid for contour lines
    const xs = new Float32Array(this.data.count);
    const ys = new Float32Array(this.data.count);
    for (let i = 0; i < this.data.count; i++) {
      const c = getCoords(this.data, i);
      xs[i] = c.x;
      ys[i] = c.y;
    }

    const grid = interpolateGrid(
      xs, ys, this.game.similarities,
      this.data.count, this.bounds, GRID_SIZE, 20
    );

    // Generate contour lines
    this.contours = generateContours(grid, GRID_SIZE, this.bounds, defaultContourLevels());

    // Reset view
    this.renderer.fitView();

    // Clear history
    this.ui.updateHistory([]);
    this.ui.historyEl = document.getElementById('guess-history');
    document.getElementById('guess-history').classList.remove('open');

    this.requestRender();

    // Focus input
    document.getElementById('guess-input').focus();
  }

  onGuess(word) {
    if (this.game.isWon) return;

    const result = this.game.guess(word);

    if (result.duplicate) return; // Silently ignore

    // Reveal fog for in-vocab guesses
    if (result.inVocab) {
      // Convert reveal radius from fraction to world units
      const worldW = this.bounds.xMax - this.bounds.xMin;
      const revealWorld = result.revealRadius * worldW;
      this.fog.reveal(result.x, result.y, revealWorld);
    }

    // Update UI
    this.ui.updateHistory(this.game.guesses);
    this.requestRender();

    // Check win
    if (result.isTarget) {
      this.ui.setInputEnabled(false);
      const btn = this.ui.showWin(this.game.targetWord, this.game.guessCount);
      btn.addEventListener('click', () => this.newGame());
    }
  }

  requestRender() {
    if (this._animFrame) return;
    this._animFrame = requestAnimationFrame(() => {
      this._animFrame = null;
      this.renderer.render(this.contours, this.fog, this.game?.guesses || []);
    });
  }
}
