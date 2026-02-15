/**
 * Map interaction: pan and zoom via mouse and touch.
 */

export class MapInteraction {
  constructor(canvas, renderer, onViewChange) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.onViewChange = onViewChange;

    this._dragging = false;
    this._lastX = 0;
    this._lastY = 0;

    // Touch state
    this._touches = new Map();
    this._pinchDist = 0;

    this.setupMouseEvents();
    this.setupTouchEvents();
    this.setupWheelEvent();
  }

  setupMouseEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      this._dragging = true;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this._dragging) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this.pan(dx, dy);
    });

    window.addEventListener('mouseup', () => {
      this._dragging = false;
    });
  }

  setupTouchEvents() {
    this.canvas.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        this._touches.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
      if (this._touches.size === 2) {
        this._pinchDist = this.getTouchDist();
      }
    }, { passive: true });

    this.canvas.addEventListener('touchmove', (e) => {
      if (this._touches.size === 1) {
        // Pan
        const t = e.changedTouches[0];
        const prev = this._touches.get(t.identifier);
        if (prev) {
          const dx = t.clientX - prev.x;
          const dy = t.clientY - prev.y;
          this._touches.set(t.identifier, { x: t.clientX, y: t.clientY });
          this.pan(dx, dy);
        }
      } else if (this._touches.size === 2) {
        // Pinch zoom
        for (const t of e.changedTouches) {
          this._touches.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
        const newDist = this.getTouchDist();
        if (this._pinchDist > 0) {
          const scale = newDist / this._pinchDist;
          const center = this.getTouchCenter();
          this.zoom(scale, center.x, center.y);
        }
        this._pinchDist = newDist;
      }
    }, { passive: true });

    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        this._touches.delete(t.identifier);
      }
      this._pinchDist = 0;
    };
    this.canvas.addEventListener('touchend', endTouch, { passive: true });
    this.canvas.addEventListener('touchcancel', endTouch, { passive: true });
  }

  setupWheelEvent() {
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const scale = e.deltaY > 0 ? 0.9 : 1.1;
      this.zoom(scale, e.clientX, e.clientY);
    }, { passive: false });
  }

  /**
   * Pan the view by pixel deltas.
   */
  pan(dx, dy) {
    this.renderer.viewX -= dx / this.renderer.viewScale;
    this.renderer.viewY -= dy / this.renderer.viewScale;
    this.onViewChange();
  }

  /**
   * Zoom the view by a scale factor, centered on a pixel position.
   */
  zoom(factor, pixelX, pixelY) {
    // World point under the cursor before zoom
    const before = this.renderer.canvasToWorld(pixelX, pixelY);

    this.renderer.viewScale *= factor;

    // Clamp zoom
    const minScale = 5;
    const maxScale = 500;
    this.renderer.viewScale = Math.max(minScale, Math.min(maxScale, this.renderer.viewScale));

    // World point under the cursor after zoom
    const after = this.renderer.canvasToWorld(pixelX, pixelY);

    // Adjust view center so the point under cursor stays fixed
    this.renderer.viewX -= (after.wx - before.wx);
    this.renderer.viewY -= (after.wy - before.wy);

    this.onViewChange();
  }

  getTouchDist() {
    const pts = [...this._touches.values()];
    if (pts.length < 2) return 0;
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  getTouchCenter() {
    const pts = [...this._touches.values()];
    if (pts.length < 2) return { x: 0, y: 0 };
    return {
      x: (pts[0].x + pts[1].x) / 2,
      y: (pts[0].y + pts[1].y) / 2,
    };
  }
}
