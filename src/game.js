/**
 * Game engine for Vectour.
 * Manages game state, guess processing, and scoring.
 */

import { getEmbedding, getCoords, dotProduct, computeAllSimilarities } from './data.js';

const MIN_REVEAL_RADIUS = 0.03;  // fraction of map extent
const MAX_REVEAL_RADIUS = 0.15;
const SIM_LOW = 0.1;   // similarity at which reveal radius starts growing
const SIM_HIGH = 0.7;  // similarity at which reveal radius is maxed

export class GameEngine {
  constructor(data) {
    this.data = data;
    this.targetIndex = -1;
    this.guesses = [];
    this.guessSet = new Set();
    this.similarities = null; // Float32Array of all-word similarities to target
  }

  /**
   * Start a new game with a random (or specified) target word.
   */
  newGame(targetIndex = null) {
    if (targetIndex === null) {
      targetIndex = Math.floor(Math.random() * this.data.count);
    }
    this.targetIndex = targetIndex;
    this.guesses = [];
    this.guessSet = new Set();

    // Pre-compute similarity of every word to the target (used for contour map)
    this.similarities = computeAllSimilarities(this.data, targetIndex);
  }

  /**
   * Get the target word string.
   */
  get targetWord() {
    return this.data.words[this.targetIndex];
  }

  /**
   * Process a guess. Returns guess result object.
   */
  guess(word) {
    const normalized = word.toLowerCase().trim();

    // Already guessed?
    if (this.guessSet.has(normalized)) {
      return { word: normalized, duplicate: true };
    }

    const index = this.data.wordToIndex.get(normalized);

    // Out of vocabulary
    if (index === undefined) {
      const result = {
        word: normalized,
        inVocab: false,
        guessNumber: this.guesses.length + 1,
      };
      this.guesses.push(result);
      this.guessSet.add(normalized);
      return result;
    }

    // In vocabulary — compute similarity and position
    const similarity = this.similarities[index];
    const { x, y } = getCoords(this.data, index);
    const revealRadius = this.getRevealRadius(similarity);
    const rank = this.computeRank(similarity);

    const result = {
      word: normalized,
      inVocab: true,
      index,
      similarity,
      rank,
      x,
      y,
      revealRadius,
      guessNumber: this.guesses.length + 1,
      isTarget: index === this.targetIndex,
    };

    this.guesses.push(result);
    this.guessSet.add(normalized);
    return result;
  }

  /**
   * Check if the game is won.
   */
  get isWon() {
    return this.guesses.some(g => g.isTarget);
  }

  /**
   * Number of guesses made.
   */
  get guessCount() {
    return this.guesses.length;
  }

  /**
   * Get guesses sorted by similarity (best first).
   */
  get sortedGuesses() {
    return [...this.guesses]
      .filter(g => g.inVocab)
      .sort((a, b) => b.similarity - a.similarity);
  }

  /**
   * Compute reveal radius from similarity (fraction of map extent).
   * Higher similarity = larger reveal.
   */
  getRevealRadius(similarity) {
    const t = Math.max(0, Math.min(1, (similarity - SIM_LOW) / (SIM_HIGH - SIM_LOW)));
    return MIN_REVEAL_RADIUS + t * (MAX_REVEAL_RADIUS - MIN_REVEAL_RADIUS);
  }

  /**
   * Compute rank: how many vocab words have higher similarity.
   * Rank 1 = this word is the most similar (i.e., the target itself).
   */
  computeRank(similarity) {
    let rank = 1;
    for (let i = 0; i < this.data.count; i++) {
      if (this.similarities[i] > similarity) rank++;
    }
    return rank;
  }
}
