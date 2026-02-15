import { describe, it, expect, beforeEach } from 'vitest';
import { GameEngine } from '../src/game.js';

// Fake game data: 5 words, 2-dim embeddings (pre-normalized unit vectors)
function makeTestData() {
  // word 0: "cat"   → [1, 0]
  // word 1: "dog"   → [0.8, 0.6]  (similar to cat)
  // word 2: "fish"  → [0, 1]      (orthogonal to cat)
  // word 3: "car"   → [-0.6, 0.8] (dissimilar to cat)
  // word 4: "truck" → [-0.8, 0.6] (dissimilar to cat)
  const words = ['cat', 'dog', 'fish', 'car', 'truck'];
  const wordToIndex = new Map(words.map((w, i) => [w, i]));
  const embeddings = new Float32Array([
    1, 0,
    0.8, 0.6,
    0, 1,
    -0.6, 0.8,
    -0.8, 0.6,
  ]);
  const coords = new Float32Array([
    0, 0,     // cat at origin
    1, 1,     // dog
    5, 5,     // fish
    -3, 4,    // car
    -4, 3,    // truck
  ]);

  return {
    words,
    wordToIndex,
    embeddings,
    coords,
    embeddingDim: 2,
    count: 5,
    coordBounds: { xMin: -4, xMax: 5, yMin: 0, yMax: 5 },
  };
}

describe('GameEngine', () => {
  let engine;

  beforeEach(() => {
    engine = new GameEngine(makeTestData());
  });

  it('starts a new game with specified target', () => {
    engine.newGame(0); // target = "cat"
    expect(engine.targetWord).toBe('cat');
    expect(engine.targetIndex).toBe(0);
    expect(engine.guessCount).toBe(0);
    expect(engine.isWon).toBe(false);
  });

  it('starts a new game with random target', () => {
    engine.newGame();
    expect(engine.targetIndex).toBeGreaterThanOrEqual(0);
    expect(engine.targetIndex).toBeLessThan(5);
  });

  it('computes all similarities to target', () => {
    engine.newGame(0); // target = "cat" = [1, 0]
    expect(engine.similarities[0]).toBeCloseTo(1.0);   // cat to cat
    expect(engine.similarities[1]).toBeCloseTo(0.8);   // cat to dog
    expect(engine.similarities[2]).toBeCloseTo(0.0);   // cat to fish
    expect(engine.similarities[3]).toBeCloseTo(-0.6);  // cat to car
  });

  it('processes a valid guess', () => {
    engine.newGame(0);
    const result = engine.guess('dog');
    expect(result.inVocab).toBe(true);
    expect(result.word).toBe('dog');
    expect(result.similarity).toBeCloseTo(0.8);
    expect(result.x).toBe(1);
    expect(result.y).toBe(1);
    expect(result.isTarget).toBe(false);
    expect(result.guessNumber).toBe(1);
  });

  it('detects win when target is guessed', () => {
    engine.newGame(0);
    engine.guess('dog');
    expect(engine.isWon).toBe(false);
    const result = engine.guess('cat');
    expect(result.isTarget).toBe(true);
    expect(engine.isWon).toBe(true);
  });

  it('tracks guess count', () => {
    engine.newGame(0);
    engine.guess('dog');
    engine.guess('fish');
    expect(engine.guessCount).toBe(2);
  });

  it('handles out-of-vocabulary words', () => {
    engine.newGame(0);
    const result = engine.guess('elephant');
    expect(result.inVocab).toBe(false);
    expect(result.word).toBe('elephant');
    expect(result.guessNumber).toBe(1);
  });

  it('detects duplicate guesses', () => {
    engine.newGame(0);
    engine.guess('dog');
    const result = engine.guess('dog');
    expect(result.duplicate).toBe(true);
  });

  it('normalizes input (lowercase, trim)', () => {
    engine.newGame(0);
    const result = engine.guess('  Dog  ');
    expect(result.word).toBe('dog');
    expect(result.inVocab).toBe(true);
  });

  it('sorts guesses by similarity', () => {
    engine.newGame(0); // target = cat
    engine.guess('car');   // -0.6
    engine.guess('dog');   // 0.8
    engine.guess('fish');  // 0.0
    const sorted = engine.sortedGuesses;
    expect(sorted[0].word).toBe('dog');
    expect(sorted[1].word).toBe('fish');
    expect(sorted[2].word).toBe('car');
  });

  it('computes rank correctly', () => {
    engine.newGame(0); // target = cat
    const result = engine.guess('dog');
    // dog similarity = 0.8. Only cat (1.0) is higher. Rank = 2.
    expect(result.rank).toBe(2);
  });

  it('reveal radius increases with similarity', () => {
    const lowRadius = engine.getRevealRadius(0.0);
    const midRadius = engine.getRevealRadius(0.4);
    const highRadius = engine.getRevealRadius(0.7);
    expect(lowRadius).toBeLessThan(midRadius);
    expect(midRadius).toBeLessThan(highRadius);
  });

  it('reveal radius is clamped at extremes', () => {
    const veryLow = engine.getRevealRadius(-0.5);
    const veryHigh = engine.getRevealRadius(1.0);
    expect(veryLow).toBeCloseTo(0.03);
    expect(veryHigh).toBeCloseTo(0.15);
  });

  it('resets state on new game', () => {
    engine.newGame(0);
    engine.guess('dog');
    engine.newGame(2);
    expect(engine.targetWord).toBe('fish');
    expect(engine.guessCount).toBe(0);
    expect(engine.isWon).toBe(false);
  });
});
