// Einkaufsliste (kommt in Meilenstein 5).
import { emptyState } from './empty.js';

export function render(root) {
  root.append(emptyState('🛒', 'Die Liste ist leer', 'Hier entsteht in Meilenstein 5 die Einkaufsliste – auch im Funkloch.'));
}
