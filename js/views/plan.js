// Wochenplan (kommt in Meilenstein 4).
import { emptyState } from './empty.js';

export function render(root) {
  root.append(emptyState('🗓️', 'Noch kein Plan', 'Hier entsteht in Meilenstein 4 der Plan für zwei Wochen.'));
}
