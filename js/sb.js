// Supabase-Client. URL und Publishable Key kommen aus config.js (öffentlich ok, geschützt wird per RLS).

const CFG = window.LEMBAS_CONFIG || {};
export const configured = Boolean(CFG.supabaseUrl && CFG.supabaseKey);

export const sb = configured
  ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
      // Session dauerhaft im Speicher der Homescreen-App halten und still erneuern
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'lembas.auth' }
    })
  : null;

// Alle Tabellen der App – für die Verbindungsprüfung in „Mehr“
export const TABLES = ['household', 'member', 'category', 'item', 'stock', 'recipe', 'recipe_step', 'recipe_ingredient',
  'recipe_variant', 'ingredient_option', 'variant_choice', 'fixed_slot', 'plan_entry', 'shopping_item', 'external_mapping', 'event_log'];

// Prüft je Tabelle, ob Lesen klappt. Fehlende Grants zeigen sich als „permission denied“ (42501),
// fehlende Verknüpfung/RLS als leerer Haushalt.
export async function checkConnection() {
  const results = await Promise.all(TABLES.map(async t => {
    const { count, error } = await sb.from(t).select('*', { count: 'exact', head: true });
    if (!error) return { table: t, ok: true, count };
    const msg = error.code === '42501' || /permission denied/i.test(error.message || '') ? 'Rechte fehlen (Grants)' : (error.message || 'Fehler');
    return { table: t, ok: false, msg };
  }));
  const house = results.find(r => r.table === 'household');
  const members = results.find(r => r.table === 'member');
  return { results, linked: house?.ok && house.count === 1, members: members?.ok ? members.count : null };
}
