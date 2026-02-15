/**
 * Fog of war for Vectour.
 * Maintains a mask grid that tracks which areas have been revealed.
 */

export class FogOfWar {
  /**
   * @param {number} gridSize - Resolution of the fog mask grid
   * @param {object} bounds - World coordinate bounds { xMin, xMax, yMin, yMax }
   */
  constructor(gridSize, bounds) {
    this.gridSize = gridSize;
    this.bounds = bounds;
    this.mask = new Float32Array(gridSize * gridSize); // 0 = fogged, 1 = revealed
  }

  /**
   * Reset fog to fully hidden.
   */
  reset() {
    this.mask.fill(0);
  }

  /**
   * Reveal terrain around a world-coordinate point with given radius.
   * Uses smooth falloff (smoothstep) for natural-looking reveal.
   * @param {number} wx - World x coordinate
   * @param {number} wy - World y coordinate
   * @param {number} radius - Reveal radius in world units
   */
  reveal(wx, wy, radius) {
    const { xMin, xMax, yMin, yMax } = this.bounds;
    const gs = this.gridSize;
    const cellW = (xMax - xMin) / (gs - 1);
    const cellH = (yMax - yMin) / (gs - 1);

    // Convert world radius to grid cells for bounds checking
    const radiusCellsX = Math.ceil(radius / cellW) + 1;
    const radiusCellsY = Math.ceil(radius / cellH) + 1;

    // Grid cell of the reveal center
    const centerGx = (wx - xMin) / cellW;
    const centerGy = (wy - yMin) / cellH;

    const gxMin = Math.max(0, Math.floor(centerGx - radiusCellsX));
    const gxMax = Math.min(gs - 1, Math.ceil(centerGx + radiusCellsX));
    const gyMin = Math.max(0, Math.floor(centerGy - radiusCellsY));
    const gyMax = Math.min(gs - 1, Math.ceil(centerGy + radiusCellsY));

    for (let gy = gyMin; gy <= gyMax; gy++) {
      for (let gx = gxMin; gx <= gxMax; gx++) {
        const px = xMin + gx * cellW;
        const py = yMin + gy * cellH;
        const dx = px - wx;
        const dy = py - wy;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < radius) {
          // Smooth falloff: 1 at center, 0 at edge
          const t = dist / radius;
          const reveal = smoothstep(1 - t);
          const idx = gy * gs + gx;
          // Never re-fog: take max of current and new reveal
          this.mask[idx] = Math.max(this.mask[idx], reveal);
        }
      }
    }
  }
}

/**
 * Smooth step function: 0→1 with smooth acceleration/deceleration.
 */
function smoothstep(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}
