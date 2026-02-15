import { describe, it, expect } from 'vitest';
import { dotProduct, cosineSimilarity, getEmbedding, getCoords, computeAllSimilarities } from '../src/data.js';

describe('dotProduct', () => {
  it('returns correct dot product', () => {
    const a = new Float32Array([1, 2, 3]);
    const b = new Float32Array([4, 5, 6]);
    expect(dotProduct(a, b)).toBeCloseTo(32); // 4+10+18
  });

  it('returns 1 for identical unit vectors', () => {
    const v = new Float32Array([1, 0, 0]);
    expect(dotProduct(v, v)).toBeCloseTo(1.0);
  });

  it('returns 0 for orthogonal unit vectors', () => {
    const a = new Float32Array([1, 0]);
    const b = new Float32Array([0, 1]);
    expect(dotProduct(a, b)).toBeCloseTo(0.0);
  });
});

describe('cosineSimilarity', () => {
  it('returns 1 for identical vectors', () => {
    const v = new Float32Array([3, 4]);
    expect(cosineSimilarity(v, v)).toBeCloseTo(1.0);
  });

  it('returns 0 for orthogonal vectors', () => {
    const a = new Float32Array([1, 0]);
    const b = new Float32Array([0, 1]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(0.0);
  });

  it('returns -1 for opposite vectors', () => {
    const a = new Float32Array([1, 0]);
    const b = new Float32Array([-1, 0]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(-1.0);
  });

  it('is scale-invariant', () => {
    const a = new Float32Array([1, 2, 3]);
    const b = new Float32Array([2, 4, 6]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(1.0);
  });
});

describe('getEmbedding', () => {
  it('slices the correct embedding from flat array', () => {
    // 3 words, 2 dims each
    const data = {
      embeddings: new Float32Array([1, 2, 3, 4, 5, 6]),
      embeddingDim: 2,
      count: 3,
    };
    const emb0 = getEmbedding(data, 0);
    expect([...emb0]).toEqual([1, 2]);

    const emb2 = getEmbedding(data, 2);
    expect([...emb2]).toEqual([5, 6]);
  });
});

describe('getCoords', () => {
  it('returns correct x,y for a word index', () => {
    const data = {
      coords: new Float32Array([10, 20, 30, 40, 50, 60]),
    };
    expect(getCoords(data, 0)).toEqual({ x: 10, y: 20 });
    expect(getCoords(data, 1)).toEqual({ x: 30, y: 40 });
    expect(getCoords(data, 2)).toEqual({ x: 50, y: 60 });
  });
});

describe('computeAllSimilarities', () => {
  it('returns similarity of all words to target', () => {
    // 3 unit vectors in 2D
    const data = {
      embeddings: new Float32Array([
        1, 0,    // word 0: [1, 0]
        0, 1,    // word 1: [0, 1]
        0.6, 0.8 // word 2: [0.6, 0.8] (unit vector)
      ]),
      embeddingDim: 2,
      count: 3,
    };

    const sims = computeAllSimilarities(data, 0); // target = word 0 ([1,0])
    expect(sims[0]).toBeCloseTo(1.0);   // self-similarity
    expect(sims[1]).toBeCloseTo(0.0);   // orthogonal
    expect(sims[2]).toBeCloseTo(0.6);   // dot([1,0], [0.6,0.8])
  });
});
