import { App } from './app.js';

const app = new App();
app.init().catch((err) => {
  console.error('Failed to initialize Vectour:', err);
  document.getElementById('guess-input').placeholder = 'Error loading game data';
});
