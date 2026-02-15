/**
 * UI components for Vectour: input bar, autocomplete, guess history.
 */

const SIM_COLORS = [
  { min: 0.7, color: '#ff3c50' },
  { min: 0.5, color: '#e8721c' },
  { min: 0.3, color: '#b4a030' },
  { min: 0.1, color: '#5096c8' },
  { min: -Infinity, color: '#1a3a5c' },
];

function simColor(sim) {
  for (const { min, color } of SIM_COLORS) {
    if (sim >= min) return color;
  }
  return SIM_COLORS[SIM_COLORS.length - 1].color;
}

export class UI {
  constructor(words, onGuess) {
    this.words = words;
    this.onGuess = onGuess;

    this.input = document.getElementById('guess-input');
    this.historyEl = document.getElementById('guess-history');
    this.autocompleteEl = null;

    this.setupInput();
    this.setupAutocomplete();
  }

  setupInput() {
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const word = this.input.value.trim();
        if (word) {
          this.onGuess(word);
          this.input.value = '';
          this.hideAutocomplete();
        }
      } else if (e.key === 'Escape') {
        this.hideAutocomplete();
      }
    });
  }

  setupAutocomplete() {
    // Create autocomplete dropdown
    this.autocompleteEl = document.createElement('div');
    this.autocompleteEl.id = 'autocomplete';
    this.autocompleteEl.style.cssText = `
      position: absolute;
      bottom: 100%;
      left: 8px;
      right: 8px;
      background: var(--surface);
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 8px;
      max-height: 200px;
      overflow-y: auto;
      display: none;
      z-index: 10;
    `;
    document.getElementById('input-bar').style.position = 'relative';
    document.getElementById('input-bar').appendChild(this.autocompleteEl);

    this.input.addEventListener('input', () => {
      const query = this.input.value.trim().toLowerCase();
      if (query.length < 2) {
        this.hideAutocomplete();
        return;
      }
      const matches = this.words
        .filter(w => w.startsWith(query))
        .slice(0, 8);
      this.showAutocomplete(matches);
    });
  }

  showAutocomplete(matches) {
    if (matches.length === 0) {
      this.hideAutocomplete();
      return;
    }

    this.autocompleteEl.innerHTML = '';
    for (const word of matches) {
      const item = document.createElement('div');
      item.textContent = word;
      item.style.cssText = `
        padding: 10px 16px;
        cursor: pointer;
        color: var(--text);
        font-family: inherit;
        font-size: 14px;
        border-bottom: 1px solid rgba(255,255,255,0.03);
      `;
      item.addEventListener('mousedown', (e) => {
        e.preventDefault(); // Prevent input blur
        this.input.value = '';
        this.hideAutocomplete();
        this.onGuess(word);
      });
      item.addEventListener('mouseenter', () => {
        item.style.background = 'rgba(255,255,255,0.05)';
      });
      item.addEventListener('mouseleave', () => {
        item.style.background = 'none';
      });
      this.autocompleteEl.appendChild(item);
    }
    this.autocompleteEl.style.display = 'block';
  }

  hideAutocomplete() {
    this.autocompleteEl.style.display = 'none';
  }

  /**
   * Update the guess history panel.
   */
  updateHistory(guesses) {
    const sorted = [...guesses]
      .filter(g => g.inVocab !== false)
      .sort((a, b) => b.similarity - a.similarity);

    const oov = guesses.filter(g => g.inVocab === false);

    this.historyEl.innerHTML = '';

    if (guesses.length === 0) return;
    this.historyEl.classList.add('open');

    // Header
    const header = document.createElement('div');
    header.style.cssText = `
      padding: 10px 16px;
      font-size: 12px;
      color: var(--text-dim);
      display: flex;
      justify-content: space-between;
      border-bottom: 1px solid rgba(255,255,255,0.05);
    `;
    header.innerHTML = `<span>${guesses.length} guesses</span>`;
    this.historyEl.appendChild(header);

    // In-vocab guesses sorted by similarity
    for (const g of sorted) {
      const row = document.createElement('div');
      row.style.cssText = `
        padding: 8px 16px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 14px;
        border-bottom: 1px solid rgba(255,255,255,0.02);
      `;

      const word = document.createElement('span');
      word.textContent = g.isTarget ? `${g.word} ★` : g.word;
      word.style.color = g.isTarget ? '#4ade80' : 'var(--text)';
      word.style.fontWeight = g.isTarget ? 'bold' : 'normal';

      const sim = document.createElement('span');
      sim.textContent = (g.similarity * 100).toFixed(1);
      sim.style.color = simColor(g.similarity);
      sim.style.fontWeight = 'bold';
      sim.style.fontSize = '13px';

      row.appendChild(word);
      row.appendChild(sim);
      this.historyEl.appendChild(row);
    }

    // OOV guesses
    for (const g of oov) {
      const row = document.createElement('div');
      row.style.cssText = `
        padding: 8px 16px;
        font-size: 13px;
        color: var(--text-dim);
        font-style: italic;
        border-bottom: 1px solid rgba(255,255,255,0.02);
      `;
      row.textContent = `${g.word} — no signal`;
      this.historyEl.appendChild(row);
    }
  }

  /**
   * Show win overlay.
   */
  showWin(targetWord, guessCount) {
    const overlay = document.createElement('div');
    overlay.id = 'win-overlay';
    overlay.style.cssText = `
      position: fixed;
      inset: 0;
      background: rgba(10, 14, 23, 0.85);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      z-index: 100;
    `;

    overlay.innerHTML = `
      <div style="text-align: center; padding: 32px;">
        <div style="font-size: 14px; color: var(--text-dim); margin-bottom: 8px;">TARGET ACQUIRED</div>
        <div style="font-size: 36px; font-weight: bold; color: #4ade80; margin-bottom: 16px;">${targetWord}</div>
        <div style="font-size: 18px; color: var(--text); margin-bottom: 32px;">${guessCount} probes deployed</div>
        <button id="new-game-btn" style="
          padding: 14px 32px;
          background: var(--accent);
          color: white;
          border: none;
          border-radius: 8px;
          font-family: inherit;
          font-size: 16px;
          cursor: pointer;
        ">New Scan</button>
      </div>
    `;

    document.body.appendChild(overlay);
    return document.getElementById('new-game-btn');
  }

  hideWin() {
    const overlay = document.getElementById('win-overlay');
    if (overlay) overlay.remove();
  }

  /**
   * Disable input (during loading or after win).
   */
  setInputEnabled(enabled) {
    this.input.disabled = !enabled;
    this.input.placeholder = enabled ? 'Type a word...' : 'Loading scanner data...';
  }
}
