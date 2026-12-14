// Gerichte und Kochmodus (kommt in Meilenstein 3).
import { emptyState } from './empty.js';

export function render(root) {
  root.append(emptyState('🍳', 'Noch keine Gerichte', 'Hier entstehen in Meilenstein 3 eure Gerichte und der Kochmodus.'));
}
