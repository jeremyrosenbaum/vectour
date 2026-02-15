/**
 * Canvas map renderer for Vectour.
 * Draws contour lines, fog of war, and guess pins on a Canvas 2D context.
 */

// Color palette: cold blues → warm oranges → hot reds
const COLOR_STOPS = [
  { val: -0.2, r: 15, g: 30, b: 60 },    // deep cold
  { val: 0.0,  r: 26, g: 58, b: 92 },     // cold blue
  { val: 0.2,  r: 50, g: 100, b: 140 },   // medium blue
  { val: 0.35, r: 80, g: 140, b: 100 },   // blue-green
  { val: 0.5,  r: 180, g: 160, b: 40 },   // warm yellow
  { val: 0.65, r: 232, g: 114, b: 28 },   // orange
  { val: 0.8,  r: 196, g: 30, b: 58 },    // hot red
  { val: 1.0,  r: 255, g: 60, b: 80 },    // bright hot
];

function levelToColor(level, alpha = 1.0) {
  // Find the two stops to interpolate between
  let lower = COLOR_STOPS[0];
  let upper = COLOR_STOPS[COLOR_STOPS.length - 1];

  for (let i = 0; i < COLOR_STOPS.length - 1; i++) {
    if (level >= COLOR_STOPS[i].val && level <= COLOR_STOPS[i + 1].val) {
      lower = COLOR_STOPS[i];
      upper = COLOR_STOPS[i + 1];
      break;
    }
  }

  const t = upper.val === lower.val ? 0 : (level - lower.val) / (upper.val - lower.val);
  const r = Math.round(lower.r + t * (upper.r - lower.r));
  const g = Math.round(lower.g + t * (upper.g - lower.g));
  const b = Math.round(lower.b + t * (upper.b - lower.b));

  return `rgba(${r},${g},${b},${alpha})`;
}

export class MapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = window.devicePixelRatio || 1;

    // View transform (in world coordinates)
    this.viewX = 0; // center of view in world coords
    this.viewY = 0;
    this.viewScale = 1; // pixels per world unit

    this.worldBounds = null;
    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const w = rect.width || window.innerWidth;
    // Height = available space above the UI bar
    const h = this.canvas.clientHeight || rect.height || window.innerHeight;

    this.canvas.width = w * this.dpr;
    this.canvas.height = h * this.dpr;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.width = w;
    this.height = h;
  }

  /**
   * Set the world bounds and auto-fit the view.
   */
  setWorldBounds(bounds) {
    this.worldBounds = bounds;
    this.fitView();
  }

  /**
   * Fit the entire world into the viewport with some padding.
   */
  fitView() {
    if (!this.worldBounds) return;
    const { xMin, xMax, yMin, yMax } = this.worldBounds;
    const worldW = xMax - xMin;
    const worldH = yMax - yMin;
    const padding = 0.1; // 10% padding

    const scaleX = this.width / (worldW * (1 + padding * 2));
    const scaleY = this.height / (worldH * (1 + padding * 2));
    this.viewScale = Math.min(scaleX, scaleY);
    this.viewX = (xMin + xMax) / 2;
    this.viewY = (yMin + yMax) / 2;
  }

  /**
   * Convert world coordinates to canvas pixel coordinates.
   */
  worldToCanvas(wx, wy) {
    const cx = (wx - this.viewX) * this.viewScale + this.width / 2;
    const cy = (wy - this.viewY) * this.viewScale + this.height / 2;
    return { cx, cy };
  }

  /**
   * Convert canvas pixel coordinates to world coordinates.
   */
  canvasToWorld(cx, cy) {
    const wx = (cx - this.width / 2) / this.viewScale + this.viewX;
    const wy = (cy - this.height / 2) / this.viewScale + this.viewY;
    return { wx, wy };
  }

  /**
   * Main render function.
   */
  render(contours, fog, guesses) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Dark background
    ctx.fillStyle = '#0a0e17';
    ctx.fillRect(0, 0, this.width, this.height);

    // Draw contours
    if (contours) {
      this.drawContours(ctx, contours);
    }

    // Apply fog of war
    if (fog) {
      this.drawFog(ctx, fog);
    }

    // Draw guess pins
    if (guesses) {
      this.drawGuesses(ctx, guesses);
    }
  }

  drawContours(ctx, contours) {
    for (const { level, segments } of contours) {
      if (segments.length === 0) continue;

      // Line width: thicker for major levels (every 0.1)
      const isMajor = Math.abs(level * 10 - Math.round(level * 10)) < 0.01;
      ctx.lineWidth = isMajor ? 1.5 : 0.7;
      ctx.strokeStyle = levelToColor(level, isMajor ? 0.9 : 0.5);

      ctx.beginPath();
      for (let i = 0; i < segments.length; i += 4) {
        const p1 = this.worldToCanvas(segments[i], segments[i + 1]);
        const p2 = this.worldToCanvas(segments[i + 2], segments[i + 3]);
        ctx.moveTo(p1.cx, p1.cy);
        ctx.lineTo(p2.cx, p2.cy);
      }
      ctx.stroke();
    }
  }

  drawFog(ctx, fog) {
    if (!this.worldBounds) return;

    const { xMin, xMax, yMin, yMax } = this.worldBounds;
    const gs = fog.gridSize;

    // Create offscreen canvas for fog mask
    if (!this._fogCanvas || this._fogCanvas.width !== gs || this._fogCanvas.height !== gs) {
      this._fogCanvas = new OffscreenCanvas(gs, gs);
      this._fogCtx = this._fogCanvas.getContext('2d');
    }

    const fogCtx = this._fogCtx;
    const imgData = fogCtx.createImageData(gs, gs);
    const data = imgData.data;

    for (let y = 0; y < gs; y++) {
      for (let x = 0; x < gs; x++) {
        const idx = (y * gs + x) * 4;
        const fogVal = 1 - fog.mask[y * gs + x]; // 1 = fogged, 0 = revealed
        data[idx] = 10;     // r
        data[idx + 1] = 14; // g
        data[idx + 2] = 23; // b (match background color)
        data[idx + 3] = Math.round(fogVal * 245); // alpha
      }
    }

    fogCtx.putImageData(imgData, 0, 0);

    // Draw fog canvas stretched over the world bounds
    const topLeft = this.worldToCanvas(xMin, yMin);
    const bottomRight = this.worldToCanvas(xMax, yMax);
    const w = bottomRight.cx - topLeft.cx;
    const h = bottomRight.cy - topLeft.cy;

    ctx.drawImage(this._fogCanvas, topLeft.cx, topLeft.cy, w, h);
  }

  drawGuesses(ctx, guesses) {
    for (let i = 0; i < guesses.length; i++) {
      const g = guesses[i];
      if (!g.inVocab) continue; // Skip OOV (handled separately)

      const { cx, cy } = this.worldToCanvas(g.x, g.y);
      const isLatest = i === guesses.length - 1;
      const pinRadius = isLatest ? 6 : 4;

      // Pin circle
      ctx.beginPath();
      ctx.arc(cx, cy, pinRadius, 0, Math.PI * 2);
      ctx.fillStyle = levelToColor(g.similarity, 0.9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Latest guess: glow
      if (isLatest) {
        ctx.beginPath();
        ctx.arc(cx, cy, pinRadius + 4, 0, Math.PI * 2);
        ctx.strokeStyle = levelToColor(g.similarity, 0.3);
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Label (only at sufficient zoom or for latest guess)
      const showLabel = isLatest || this.viewScale > 30;
      if (showLabel) {
        ctx.font = `${isLatest ? 'bold ' : ''}11px "SF Mono", "Cascadia Code", monospace`;
        ctx.fillStyle = 'rgba(200, 214, 229, 0.9)';
        ctx.textAlign = 'center';
        ctx.fillText(g.word, cx, cy - pinRadius - 5);
      }
    }
  }
}
