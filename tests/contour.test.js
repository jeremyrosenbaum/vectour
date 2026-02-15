import { describe, it, expect } from 'vitest';
import { interpolateGrid, marchingSquares, generateContours, defaultContourLevels, buildSpatialIndex } from '../src/contour.js';

describe('buildSpatialIndex', () => {
  it('assigns points to correct buckets', () => {
    const xs = new Float32Array([0, 5, 10]);
    const ys = new Float32Array([0, 5, 10]);
    const bounds = { xMin: 0, xMax: 10, yMin: 0, yMax: 10 };
    const index = buildSpatialIndex(xs, ys, 3, bounds, 4);
    expect(index.bucketCount).toBe(4);
    // Points should be in different buckets
    const allPoints = index.buckets.flat();
    expect(allPoints.sort()).toEqual([0, 1, 2]);
  });
});

describe('interpolateGrid', () => {
  it('returns a grid with correct dimensions', () => {
    const xs = new Float32Array([0, 10]);
    const ys = new Float32Array([0, 10]);
    const values = new Float32Array([0, 1]);
    const bounds = { xMin: 0, xMax: 10, yMin: 0, yMax: 10 };
    const grid = interpolateGrid(xs, ys, values, 2, bounds, 5);
    expect(grid.length).toBe(25); // 5x5
  });

  it('values near a point closely match that point', () => {
    // One point at center with value 1.0
    const xs = new Float32Array([5]);
    const ys = new Float32Array([5]);
    const values = new Float32Array([1.0]);
    const bounds = { xMin: 0, xMax: 10, yMin: 0, yMax: 10 };
    const grid = interpolateGrid(xs, ys, values, 1, bounds, 11);
    // Center of 11x11 grid is index [5,5]
    expect(grid[5 * 11 + 5]).toBeCloseTo(1.0, 1);
  });

  it('produces smooth gradient between two points', () => {
    // Two points: value 0 at left, value 1 at right
    const xs = new Float32Array([0, 10]);
    const ys = new Float32Array([5, 5]);
    const values = new Float32Array([0, 1]);
    const bounds = { xMin: 0, xMax: 10, yMin: 0, yMax: 10 };
    const grid = interpolateGrid(xs, ys, values, 2, bounds, 11);
    // Along the middle row (y=5, gy=5), values should increase left to right
    const midRow = [];
    for (let x = 0; x < 11; x++) {
      midRow.push(grid[5 * 11 + x]);
    }
    for (let i = 1; i < midRow.length; i++) {
      expect(midRow[i]).toBeGreaterThanOrEqual(midRow[i - 1] - 0.01);
    }
  });
});

describe('marchingSquares', () => {
  it('returns empty array for uniform grid above threshold', () => {
    const grid = new Float32Array(9).fill(1.0); // 3x3, all above
    const bounds = { xMin: 0, xMax: 2, yMin: 0, yMax: 2 };
    const segments = marchingSquares(grid, 3, 0.5, bounds);
    expect(segments.length).toBe(0);
  });

  it('returns empty array for uniform grid below threshold', () => {
    const grid = new Float32Array(9).fill(0.0); // 3x3, all below
    const bounds = { xMin: 0, xMax: 2, yMin: 0, yMax: 2 };
    const segments = marchingSquares(grid, 3, 0.5, bounds);
    expect(segments.length).toBe(0);
  });

  it('generates segments for a simple threshold crossing', () => {
    // 3x3 grid: left side low, right side high
    const grid = new Float32Array([
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
    ]);
    const bounds = { xMin: 0, xMax: 2, yMin: 0, yMax: 2 };
    const segments = marchingSquares(grid, 3, 0.5, bounds);
    // Should have line segments (4 floats per segment)
    expect(segments.length).toBeGreaterThan(0);
    expect(segments.length % 4).toBe(0);
  });

  it('segments are within bounds', () => {
    // Random-ish grid
    const grid = new Float32Array([
      0.1, 0.3, 0.8,
      0.2, 0.6, 0.9,
      0.1, 0.4, 0.7,
    ]);
    const bounds = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 };
    const segments = marchingSquares(grid, 3, 0.5, bounds);
    for (let i = 0; i < segments.length; i += 4) {
      expect(segments[i]).toBeGreaterThanOrEqual(-5.01);
      expect(segments[i]).toBeLessThanOrEqual(5.01);
      expect(segments[i + 1]).toBeGreaterThanOrEqual(-5.01);
      expect(segments[i + 1]).toBeLessThanOrEqual(5.01);
    }
  });
});

describe('generateContours', () => {
  it('generates contours at multiple levels', () => {
    const grid = new Float32Array([
      0.1, 0.3, 0.8,
      0.2, 0.6, 0.9,
      0.1, 0.4, 0.7,
    ]);
    const bounds = { xMin: 0, xMax: 2, yMin: 0, yMax: 2 };
    const contours = generateContours(grid, 3, bounds, [0.3, 0.5, 0.7]);
    expect(contours.length).toBe(3);
    expect(contours[0].level).toBe(0.3);
    expect(contours[1].level).toBe(0.5);
    expect(contours[2].level).toBe(0.7);
    // Each should have some segments (this grid crosses all thresholds)
    contours.forEach(c => {
      expect(c.segments.length).toBeGreaterThan(0);
    });
  });
});

describe('defaultContourLevels', () => {
  it('returns an array of sorted levels', () => {
    const levels = defaultContourLevels();
    expect(levels.length).toBeGreaterThan(10);
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i]).toBeGreaterThan(levels[i - 1]);
    }
  });
});
