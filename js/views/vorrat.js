// Vorrat – „der digitale Kühlschrank“ (kommt in Meilenstein 2).
import { emptyState } from './empty.js';

export function render(root) {
  root.append(emptyState('🧺', 'Noch nichts im Vorrat', 'Nicht einmal ein Bissen Lembas. Hier entsteht in Meilenstein 2 euer Vorrat.'));
}
