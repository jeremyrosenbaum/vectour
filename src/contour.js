/**
 * Contour surface generation for Vectour.
 * IDW interpolation from scattered UMAP points to a regular grid,
 * then marching squares to extract contour lines.
 */

/**
 * Build a spatial index (grid of buckets) for fast nearest-neighbor lookup.
 */
export function buildSpatialIndex(xs, ys, count, bounds, bucketCount = 64) {
  const { xMin, xMax, yMin, yMax } = bounds;
  const bw = (xMax - xMin) / bucketCount;
  const bh = (yMax - yMin) / bucketCount;
  const buckets = new Array(bucketCount * bucketCount);
  for (let i = 0; i < buckets.length; i++) buckets[i] = [];

  for (let i = 0; i < count; i++) {
    const bx = Math.min(bucketCount - 1, Math.max(0, Math.floor((xs[i] - xMin) / bw)));
    const by = Math.min(bucketCount - 1, Math.max(0, Math.floor((ys[i] - yMin) / bh)));
    buckets[by * bucketCount + bx].push(i);
  }

  return { buckets, bucketCount, bw, bh, bounds };
}

/**
 * Find the k nearest point indices to (x, y) using the spatial index.
 */
function findNearest(index, x, y, xs, ys, k = 20) {
  const { buckets, bucketCount, bw, bh, bounds } = index;
  const bx = Math.min(bucketCount - 1, Math.max(0, Math.floor((x - bounds.xMin) / bw)));
  const by = Math.min(bucketCount - 1, Math.max(0, Math.floor((y - bounds.yMin) / bh)));

  // Search expanding rings of buckets until we have enough points
  const candidates = [];
  for (let radius = 0; radius < bucketCount && candidates.length < k * 2; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        // Only check the ring border, not interior (already checked)
        if (radius > 0 && Math.abs(dx) < radius && Math.abs(dy) < radius) continue;
        const nx = bx + dx;
        const ny = by + dy;
        if (nx < 0 || nx >= bucketCount || ny < 0 || ny >= bucketCount) continue;
        const bucket = buckets[ny * bucketCount + nx];
        for (let i = 0; i < bucket.length; i++) {
          candidates.push(bucket[i]);
        }
      }
    }
  }

  // Sort by distance, return top k
  candidates.sort((a, b) => {
    const da = (xs[a] - x) ** 2 + (ys[a] - y) ** 2;
    const db = (xs[b] - x) ** 2 + (ys[b] - y) ** 2;
    return da - db;
  });

  return candidates.slice(0, k);
}

/**
 * Interpolate a regular grid from scattered points using IDW.
 * @param {Float32Array} xs - x coordinates of points
 * @param {Float32Array} ys - y coordinates of points
 * @param {Float32Array} values - value at each point (similarity)
 * @param {number} count - number of points
 * @param {object} bounds - { xMin, xMax, yMin, yMax }
 * @param {number} gridSize - grid resolution (gridSize x gridSize)
 * @param {number} k - number of nearest neighbors for IDW
 * @returns {Float32Array} grid values (gridSize * gridSize)
 */
export function interpolateGrid(xs, ys, values, count, bounds, gridSize = 200, k = 20) {
  const { xMin, xMax, yMin, yMax } = bounds;
  const grid = new Float32Array(gridSize * gridSize);
  const index = buildSpatialIndex(xs, ys, count, bounds);
  const cellW = (xMax - xMin) / (gridSize - 1);
  const cellH = (yMax - yMin) / (gridSize - 1);

  for (let gy = 0; gy < gridSize; gy++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const px = xMin + gx * cellW;
      const py = yMin + gy * cellH;

      const nearest = findNearest(index, px, py, xs, ys, k);

      let weightSum = 0;
      let valueSum = 0;

      for (let i = 0; i < nearest.length; i++) {
        const idx = nearest[i];
        const dx = xs[idx] - px;
        const dy = ys[idx] - py;
        const distSq = dx * dx + dy * dy;

        if (distSq < 1e-10) {
          // Exactly on a point
          weightSum = 1;
          valueSum = values[idx];
          break;
        }

        const weight = 1 / distSq; // IDW power=2
        weightSum += weight;
        valueSum += weight * values[idx];
      }

      grid[gy * gridSize + gx] = weightSum > 0 ? valueSum / weightSum : 0;
    }
  }

  return grid;
}

/**
 * Marching squares: generate contour line segments at a given threshold.
 * @param {Float32Array} grid - gridSize x gridSize grid of values
 * @param {number} gridSize
 * @param {number} threshold
 * @param {object} bounds - { xMin, xMax, yMin, yMax } for coordinate mapping
 * @returns {Float32Array} segments as [x1,y1,x2,y2, x1,y1,x2,y2, ...] in world coords
 */
export function marchingSquares(grid, gridSize, threshold, bounds) {
  const segments = [];
  const { xMin, xMax, yMin, yMax } = bounds;
  const cellW = (xMax - xMin) / (gridSize - 1);
  const cellH = (yMax - yMin) / (gridSize - 1);

  for (let y = 0; y < gridSize - 1; y++) {
    for (let x = 0; x < gridSize - 1; x++) {
      const tl = grid[y * gridSize + x];
      const tr = grid[y * gridSize + x + 1];
      const br = grid[(y + 1) * gridSize + x + 1];
      const bl = grid[(y + 1) * gridSize + x];

      // Classify corners: 1 if >= threshold, 0 if below
      const code = (tl >= threshold ? 8 : 0)
                 | (tr >= threshold ? 4 : 0)
                 | (br >= threshold ? 2 : 0)
                 | (bl >= threshold ? 1 : 0);

      if (code === 0 || code === 15) continue;

      // Interpolation along edges
      const wx = xMin + x * cellW;
      const wy = yMin + y * cellH;

      const lerp = (v1, v2) => {
        const d = v2 - v1;
        return Math.abs(d) < 1e-10 ? 0.5 : (threshold - v1) / d;
      };

      // Edge midpoints (interpolated)
      const top    = { x: wx + lerp(tl, tr) * cellW, y: wy };
      const right  = { x: wx + cellW, y: wy + lerp(tr, br) * cellH };
      const bottom = { x: wx + lerp(bl, br) * cellW, y: wy + cellH };
      const left   = { x: wx, y: wy + lerp(tl, bl) * cellH };

      // Lookup table for line segments per case
      const addSeg = (a, b) => segments.push(a.x, a.y, b.x, b.y);

      switch (code) {
        case 1:  addSeg(left, bottom); break;
        case 2:  addSeg(bottom, right); break;
        case 3:  addSeg(left, right); break;
        case 4:  addSeg(top, right); break;
        case 5:  // Saddle: use average to disambiguate
          if ((tl + br) / 2 >= threshold) {
            addSeg(top, left); addSeg(bottom, right);
          } else {
            addSeg(top, right); addSeg(left, bottom);
          }
          break;
        case 6:  addSeg(top, bottom); break;
        case 7:  addSeg(top, left); break;
        case 8:  addSeg(top, left); break;
        case 9:  addSeg(top, bottom); break;
        case 10: // Saddle
          if ((tl + br) / 2 >= threshold) {
            addSeg(top, right); addSeg(left, bottom);
          } else {
            addSeg(top, left); addSeg(bottom, right);
          }
          break;
        case 11: addSeg(top, right); break;
        case 12: addSeg(left, right); break;
        case 13: addSeg(bottom, right); break;
        case 14: addSeg(left, bottom); break;
      }
    }
  }

  return new Float32Array(segments);
}

/**
 * Generate contour lines at multiple levels.
 * @returns {Array<{level: number, segments: Float32Array}>}
 */
export function generateContours(grid, gridSize, bounds, levels) {
  return levels.map(level => ({
    level,
    segments: marchingSquares(grid, gridSize, level, bounds),
  }));
}

/**
 * Default contour levels for the game.
 * More dense near high similarity (the interesting part).
 */
export function defaultContourLevels() {
  const levels = [];
  // Coarse levels from -0.2 to 0.3
  for (let v = -0.2; v <= 0.3; v += 0.1) levels.push(v);
  // Medium levels from 0.3 to 0.6
  for (let v = 0.35; v <= 0.6; v += 0.05) levels.push(v);
  // Fine levels from 0.6 to 1.0
  for (let v = 0.625; v <= 1.0; v += 0.025) levels.push(v);
  return levels;
}
