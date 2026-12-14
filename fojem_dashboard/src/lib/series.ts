export interface DailyPoint {
  /** Jour ISO « AAAA-MM-JJ ». */
  date: string;
  value: number;
}

type RawDaily =
  | Record<string, number | string>
  | { date: string; count?: number | string; total?: number | string }[]
  | undefined
  | null;

const DAY_MS = 86_400_000;

function toMap(raw: RawDaily): Map<string, number> {
  const map = new Map<string, number>();
  if (!raw) return map;
  if (Array.isArray(raw)) {
    for (const r of raw) map.set(r.date.slice(0, 10), Number(r.count ?? r.total ?? 0) || 0);
  } else {
    for (const [date, v] of Object.entries(raw)) map.set(date.slice(0, 10), Number(v) || 0);
  }
  return map;
}

/**
 * Une valeur par jour de `from` à `to` inclus. Le backend ne renvoie que les
 * jours qui ont des données : sans ce remplissage, l'axe sauterait des jours
 * et une courbe relierait deux points éloignés comme s'ils étaient voisins.
 * Un jour absent vaut 0 (aucun trajet, aucune commission ce jour-là).
 */
export function dailySeries(from: string | undefined, to: string | undefined, raw: RawDaily): DailyPoint[] {
  const values = toMap(raw);
  if (!from || !to) {
    return [...values.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
  }
  const start = Date.parse(`${from.slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return [];
  const out: DailyPoint[] = [];
  for (let t = start; t <= end; t += DAY_MS) {
    const date = new Date(t).toISOString().slice(0, 10);
    out.push({ date, value: values.get(date) ?? 0 });
  }
  return out;
}

export function sumSeries(points: DailyPoint[]): number {
  return points.reduce((s, p) => s + p.value, 0);
}

const SHORT_DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const LONG_DAY = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** « 7 déc. » pour l'axe. */
export function shortDay(iso: string): string {
  return SHORT_DAY.format(new Date(`${iso}T00:00:00Z`));
}

/** « dim. 7 décembre » pour l'infobulle. */
export function longDay(iso: string): string {
  return LONG_DAY.format(new Date(`${iso}T00:00:00Z`));
}

/** 12 500 → « 12,5 k » ; sous 1 000, le nombre tel quel. */
export function compactNumber(v: number): string {
  if (Math.abs(v) < 1000) return v.toLocaleString("fr-FR");
  return `${(v / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} k`;
}
