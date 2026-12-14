// Leerer Zustand für Bereiche, die in späteren Meilensteinen gefüllt werden.
import { el } from '../ui.js';

export const emptyState = (glyph, title, text) =>
  el('section', { class: 'card empty' }, el('div', { class: 'glyph', 'aria-hidden': 'true' }, glyph), el('h2', {}, title), el('p', { class: 'muted' }, text));
