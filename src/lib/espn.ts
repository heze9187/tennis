// Thin client for ESPN's public (unauthenticated, CORS-enabled) tennis API.
import type { Athlete, Draw, Match, MatchSide, RankingRow, Tour } from "./types";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/tennis";
const CORE = "https://sports.core.api.espn.com/v2/sports/tennis/leagues";
const HEADSHOT = "https://a.espncdn.com/i/headshots/tennis/players/full";

export const SINGLES: Record<Tour, string> = { atp: "Men's Singles", wta: "Women's Singles" };

const ROUND_ORDER = [
  "Round 1",
  "Round 2",
  "Round 3",
  "Round 4",
  "Quarterfinal",
  "Semifinal",
  "Final",
];

async function getJson<T = any>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ESPN request failed (${res.status})`);
  return res.json();
}

const yyyymmdd = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");

/* ---------------- matches ---------------- */

function toSide(c: any): MatchSide {
  const a = c.athlete ?? {};
  return {
    id: String(c.id),
    name: a.displayName ?? "TBD",
    shortName: a.shortName ?? a.displayName ?? "TBD",
    flag: a.flag?.href ?? "",
    country: a.flag?.alt ?? "",
    seed: null,
    rank: c.curatedRank?.current ?? null,
    winner: Boolean(c.winner),
    sets: (c.linescores ?? []).map((s: any) => ({
      games: s.value ?? 0,
      tiebreak: s.tiebreak,
      won: s.winner,
    })),
  };
}

function toMatch(c: any): Match {
  const comps = [...(c.competitors ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const sides = comps.map(toSide);
  while (sides.length < 2) sides.push(placeholder("TBD"));
  return {
    id: String(c.id),
    round: c.round?.displayName ?? "",
    date: c.date,
    state: c.status?.type?.state ?? "pre",
    detail: c.status?.type?.shortDetail ?? "",
    court: c.venue?.court,
    note: c.notes?.[0]?.text,
    sides: [sides[0], sides[1]],
  };
}

export function placeholder(kind: "TBD" | "Bye"): MatchSide {
  return { id: kind, name: kind, shortName: kind, flag: "", country: "", seed: null, rank: null, winner: false, sets: [], placeholder: kind };
}

/** Seeds only appear in ESPN's result notes: "(1) Jannik Sinner (ITA) bt (WC) ...". */
function applySeeds(matches: Match[]) {
  const seeds = new Map<string, string>();
  const re = /\((\d+|WC|Q|LL|PR|SE|Alt)\)\s+([^()]+?)\s+\(/g;
  for (const m of matches) {
    for (const [, seed, name] of m.note?.matchAll(re) ?? []) seeds.set(name.trim(), seed);
  }
  for (const m of matches) for (const s of m.sides) s.seed = seeds.get(s.name) ?? null;
}

/** Standard seeding order for a bracket of n slots, e.g. 8 -> [1,8,5,4,3,6,7,2]. */
function seedOrder(n: number): number[] {
  let order = [1, 2];
  while (order.length < n) {
    const size = order.length * 2;
    order = order.flatMap((s) => [s, size + 1 - s]);
  }
  return order;
}

/**
 * ESPN lists matches by start time, not draw position, so the bracket is rebuilt:
 * the deepest round present is the anchor, and every earlier round is ordered by
 * following each player back to the match they came from.
 */
function buildBracket(matches: Match[]): Draw["rounds"] {
  const byRound = new Map<string, Match[]>();
  for (const m of matches) {
    if (!ROUND_ORDER.includes(m.round)) continue;
    byRound.set(m.round, [...(byRound.get(m.round) ?? []), m]);
  }
  const present = ROUND_ORDER.filter((r) => byRound.has(r));
  if (!present.length) return [];

  // The bracket should run from the first present round all the way to the Final.
  const first = ROUND_ORDER.indexOf(present[0]);
  const names = ROUND_ORDER.slice(first);
  const deepestIdx = names.indexOf(present.at(-1)!);
  const deepest = byRound.get(names[deepestIdx])!;

  // Order the anchor round by seed position (best seed in each match).
  const slots = 2 ** (names.length - 1 - deepestIdx);
  const order = seedOrder(Math.max(slots, 1));
  const seedNum = (s: MatchSide) => (s.seed && /^\d+$/.test(s.seed) ? Number(s.seed) : 999);
  const best = (m: Match) => Math.min(...m.sides.map(seedNum));
  const anchor: (Match | null)[] = new Array(slots).fill(null);
  const sorted = [...deepest].sort((a, b) => best(a) - best(b));
  sorted.forEach((m, i) => {
    const pos = order.indexOf(i + 1);
    if (pos >= 0 && pos < slots && !anchor[pos]) anchor[pos] = m;
    else {
      const free = anchor.findIndex((x) => !x);
      if (free >= 0) anchor[free] = m;
    }
  });

  const rounds: Draw["rounds"] = [];
  rounds[deepestIdx] = { name: names[deepestIdx], matches: anchor };

  // Walk backwards: each slot in round r feeds two slots in round r-1.
  for (let r = deepestIdx - 1; r >= 0; r--) {
    const pool = [...(byRound.get(names[r]) ?? [])];
    const take = (playerId: string | undefined): Match | null => {
      if (!playerId || playerId === "TBD" || playerId === "Bye") return null;
      const i = pool.findIndex((m) => m.sides.some((s) => s.id === playerId));
      return i >= 0 ? pool.splice(i, 1)[0] : null;
    };
    const next = rounds[r + 1].matches;
    const cur: (Match | null)[] = [];
    for (const m of next) {
      cur.push(take(m?.sides[0].id), take(m?.sides[1].id));
    }
    // Anything left over (unknown lineage) fills the empty slots in order.
    for (let i = 0; i < cur.length && pool.length; i++) if (!cur[i]) cur[i] = pool.shift()!;
    // A known player with no earlier match had a bye.
    cur.forEach((m, i) => {
      const parent = next[i >> 1]?.sides[i & 1];
      if (m || !parent || parent.placeholder) return;
      cur[i] = {
        id: `bye-${names[r]}-${parent.id}`,
        round: names[r],
        date: "",
        state: "post",
        detail: "Bye",
        sides: [{ ...parent, winner: true, sets: [] }, placeholder("Bye")],
      };
    });
    rounds[r] = { name: names[r], matches: cur };
  }

  // Rounds after the anchor are empty TBD slots for now.
  for (let r = deepestIdx + 1; r < names.length; r++) {
    rounds[r] = { name: names[r], matches: new Array(2 ** (names.length - 1 - r)).fill(null) };
  }
  return rounds;
}

/** Hide everything that had not happened yet at `asOf` (time-travel mode). */
function asOfView(m: Match, asOf: Date | null): Match | null {
  if (!asOf || !m.date) return m;
  const start = new Date(m.date);
  if (start > asOf) return null;
  return m;
}

export async function fetchDraw(
  tour: Tour,
  eventId: string,
  day: Date,
  asOf: Date | null,
): Promise<Draw> {
  const data = await getJson(`${SITE}/${tour}/scoreboard?dates=${yyyymmdd(day)}`);
  const event = (data.events ?? []).find((e: any) => e.id === eventId);
  if (!event) throw new Error("This tournament has no draw on ESPN for that date yet.");
  const group = (event.groupings ?? []).find((g: any) => g.grouping?.displayName === SINGLES[tour]);
  const all: Match[] = (group?.competitions ?? [])
    .filter((c: any) => !/qualif/i.test(c.round?.displayName ?? ""))
    .map(toMatch);
  applySeeds(all);

  const rounds = buildBracket(all).map((r) => ({
    ...r,
    matches: r.matches.map((m) => (m ? asOfView(m, asOf) : null)),
  }));

  const groupStage = all
    .filter((m) => /group|robin/i.test(m.round))
    .map((m) => asOfView(m, asOf))
    .filter((m): m is Match => Boolean(m))
    .sort((a, b) => a.date.localeCompare(b.date));

  return { eventId, name: event.name, rounds, groupStage, fetchedAt: Date.now() };
}

/* ---------------- live scoreboard ---------------- */

/** Event ids ESPN currently reports as in progress. */
export async function fetchLiveEventIds(tour: Tour): Promise<Set<string>> {
  const data = await getJson(`${SITE}/${tour}/scoreboard`);
  return new Set((data.events ?? []).filter((e: any) => e.status?.type?.state === "in").map((e: any) => e.id));
}

/* ---------------- players ---------------- */

const athleteCache = new Map<string, Promise<Athlete>>();

export function fetchAthlete(tour: Tour, id: string): Promise<Athlete> {
  const key = `${tour}:${id}`;
  if (!athleteCache.has(key)) {
    athleteCache.set(
      key,
      getJson(`${CORE}/${tour}/athletes/${id}`).then((a: any) => ({
        id,
        name: a.displayName,
        age: a.age,
        dob: a.dateOfBirth,
        birthPlace: a.birthPlace?.summary,
        height: a.displayHeight,
        weight: a.displayWeight,
        hand: a.hand?.displayValue,
        turnedPro: a.debutYear,
        headshot: `${HEADSHOT}/${id}.png`,
        espnUrl: a.links?.find((l: any) => l.rel?.includes("playercard"))?.href,
      })),
    );
    athleteCache.get(key)!.catch(() => athleteCache.delete(key));
  }
  return athleteCache.get(key)!;
}

const careerCache = new Map<string, Promise<number | null>>();

/** Career singles titles, from ESPN's athlete statistics; null when not reported. */
export function fetchCareerTitles(tour: Tour, id: string): Promise<number | null> {
  const key = `${tour}:${id}`;
  if (!careerCache.has(key)) {
    careerCache.set(
      key,
      getJson(`${CORE}/${tour}/athletes/${id}/statistics`).then((d: any) => {
        for (const c of d.splits?.categories ?? [])
          for (const s of c.stats ?? []) if (s.name === "singlesTitles" && s.value != null) return Number(s.value);
        return null;
      }),
    );
    careerCache.get(key)!.catch(() => careerCache.delete(key));
  }
  return careerCache.get(key)!;
}

export const headshotUrl = (id: string) => `${HEADSHOT}/${id}.png`;

const rankingCache = new Map<Tour, Promise<Map<string, RankingRow>>>();

/** Core API `$ref`s come back as http://, which a page served over https cannot load. */
const httpsRef = (ref: string) => ref.replace(/^http:/, "https:");

/**
 * Current singles rankings from the core API. The site API's /rankings endpoint
 * sends its CORS header twice, so browsers reject it; the core API sends it once.
 * The index lists the latest ranking week as a `$ref`; each rank names its athlete
 * only by `$ref`, so the id is read from that URL.
 */
export function fetchRankings(tour: Tour): Promise<Map<string, RankingRow>> {
  if (!rankingCache.has(tour)) {
    rankingCache.set(
      tour,
      (async () => {
        const index = await getJson(`${CORE}/${tour}/rankings`);
        const ref = index.items?.[0]?.$ref;
        if (!ref) throw new Error("ESPN has no rankings for this tour.");
        const d = await getJson(httpsRef(ref));
        const rows = new Map<string, RankingRow>();
        for (const r of d.ranks ?? []) {
          const id = /\/athletes\/(\d+)/.exec(r.athlete?.$ref ?? "")?.[1];
          if (id) rows.set(id, { rank: r.current, points: r.points, athleteId: id });
        }
        return rows;
      })(),
    );
    rankingCache.get(tour)!.catch(() => rankingCache.delete(tour));
  }
  return rankingCache.get(tour)!;
}
