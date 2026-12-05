import type { Season, Status, Tier, Tour, Tournament } from "./types";

export async function loadSeason(year: number): Promise<Season> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/season-${year}.json`);
  if (!res.ok) throw new Error(`No season data for ${year}`);
  return res.json();
}

export const TIERS: { id: Tier; label: (t: Tour) => string; color: string; r: number }[] = [
  { id: "GS", label: () => "Grand Slam", color: "#f5c542", r: 9 },
  { id: "FINALS", label: () => "Finals", color: "#ff6b6b", r: 8.5 },
  { id: "1000", label: (t) => (t === "atp" ? "Masters 1000" : "WTA 1000"), color: "#4fd1c5", r: 7 },
  { id: "500", label: (t) => `${t.toUpperCase()} 500`, color: "#b18cff", r: 5.5 },
  { id: "250", label: (t) => `${t.toUpperCase()} 250`, color: "#8aa4c8", r: 4.5 },
];
export const tierInfo = (t: Tier) => TIERS.find((x) => x.id === t)!;

export const SURFACE_COLOR: Record<string, string> = {
  Hard: "#3d8bfd",
  Clay: "#e0703a",
  Grass: "#4caf50",
};

/** Status of a tournament as seen from `asOf`. */
export function statusAt(t: Tournament, asOf: Date): Status {
  if (!t.start || !t.end) return "upcoming";
  const start = new Date(t.start);
  const end = new Date(t.end);
  if (asOf < start) return "upcoming";
  // ESPN's end date runs a little past the final; trust the champion if we have one.
  const finalDay = t.lastMatch ? new Date(t.lastMatch) : end;
  if (asOf >= end || (t.champion && asOf > endOfDay(finalDay))) return "completed";
  return "live";
}

export function endOfDay(d: Date) {
  const x = new Date(d);
  x.setUTCHours(23, 59, 59, 999);
  return x;
}

export function fmtRange(t: Tournament) {
  if (!t.mainDrawStart || !t.end) return "Dates TBA";
  const s = new Date(t.mainDrawStart);
  const e = t.lastMatch ? new Date(t.lastMatch) : new Date(t.end);
  const o: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", timeZone: "UTC" };
  return `${s.toLocaleDateString(undefined, o)} – ${e.toLocaleDateString(undefined, o)}`;
}

/** Titles per player across a tour's season (up to `asOf`). */
export function titlesBy(tours: Tournament[], asOf: Date) {
  const map = new Map<string, Tournament[]>();
  for (const t of tours) {
    if (!t.champion || statusAt(t, asOf) !== "completed") continue;
    map.set(t.champion.id, [...(map.get(t.champion.id) ?? []), t]);
  }
  return map;
}
