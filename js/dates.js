// Datumshelfer. Daten sind Strings im Format YYYY-MM-DD in lokaler Zeit (wie die Spalte `date` in Postgres).

const pad = n => String(n).padStart(2, '0');
const toStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export const today = () => toStr(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return toStr(d); };
export const daysUntil = s => Math.round((parse(s) - parse(today())) / 86400000);

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const fmt = s => { const d = parse(s); return `${WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`; };

// Dringlichkeit: heute/morgen (oder drüber) · ≤ 3 Tage · ok
export const urgency = s => {
  if (!s) return 'none';
  const n = daysUntil(s);
  return n <= 1 ? 'urgent' : n <= 3 ? 'soon' : 'fine';
};

export function expiryLabel(s) {
  const n = daysUntil(s);
  if (n < -1) return `seit ${-n} Tagen abgelaufen`;
  if (n === -1) return 'seit gestern abgelaufen';
  if (n === 0) return 'läuft heute ab';
  if (n === 1) return 'läuft morgen ab';
  if (n <= 6) return `noch ${n} Tage`;
  return `bis ${fmt(s)}`;
}
