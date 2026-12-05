// Builds public/data/season-<year>.json from ESPN's public tennis API.
// For every tournament in src/data/catalog.json it records the dates, status,
// and (when finished) the singles champion, runner-up and final score.
//
// Usage: node scripts/build-season.mjs [year]
import { readFile, writeFile, mkdir } from "node:fs/promises";

const YEAR = Number(process.argv[2] ?? new Date().getFullYear());
const API = "https://site.api.espn.com/apis/site/v2/sports/tennis";
const SINGLES = { atp: "Men's Singles", wta: "Women's Singles" };
// Smaller windows keep each response a manageable size.
const WINDOWS = [
  ["0101", "0331"],
  ["0401", "0630"],
  ["0701", "0930"],
  ["1001", "1231"],
];

const catalog = JSON.parse(await readFile(new URL("../src/data/catalog.json", import.meta.url), "utf8"));

async function getJson(url, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.json();
    } catch (err) {
      if (i >= tries - 1) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

export function setScores(match, winnerFirst = true) {
  const [a, b] = winnerFirst
    ? [...match.competitors].sort((x, y) => Number(y.winner) - Number(x.winner))
    : match.competitors;
  const sets = (a.linescores ?? []).map((s, i) => {
    const o = b.linescores?.[i] ?? {};
    let str = `${s.value ?? 0}-${o.value ?? 0}`;
    if (s.tiebreak != null && o.tiebreak != null) str += `(${Math.min(s.tiebreak, o.tiebreak)})`;
    return str;
  });
  return sets.join(" ");
}

function player(c) {
  if (!c) return null;
  return {
    id: c.id,
    name: c.athlete?.displayName ?? "TBD",
    country: c.athlete?.flag?.alt ?? "",
    flag: c.athlete?.flag?.href ?? "",
    rank: c.curatedRank?.current ?? null,
  };
}

const out = { year: YEAR, generatedAt: new Date().toISOString(), tours: {} };

for (const tour of ["atp", "wta"]) {
  const events = new Map();
  for (const [from, to] of WINDOWS) {
    const data = await getJson(`${API}/${tour}/scoreboard?dates=${YEAR}${from}-${YEAR}${to}`);
    for (const e of data.events ?? []) events.set(e.id, e);
    process.stdout.write(`${tour} ${from}-${to}: ${data.events?.length ?? 0} events\n`);
  }

  out.tours[tour] = catalog[tour].map((t) => {
    const e = events.get(`${t.espnId}-${YEAR}`);
    const base = { ...t, eventId: `${t.espnId}-${YEAR}`, found: Boolean(e) };
    if (!e) return base;

    const group = (e.groupings ?? []).find((g) => g.grouping?.displayName === SINGLES[tour]);
    const main = (group?.competitions ?? []).filter((c) => !/qualif/i.test(c.round?.displayName ?? ""));
    const dates = main.map((c) => c.date).filter(Boolean).sort();
    const final = main.find((c) => c.round?.displayName === "Final");
    const done = final?.status?.type?.completed;
    const winner = done ? final.competitors.find((c) => c.winner) : null;
    const loser = done ? final.competitors.find((c) => !c.winner) : null;

    return {
      ...base,
      espnName: e.name,
      start: e.date,
      end: e.endDate,
      mainDrawStart: dates[0] ?? e.date,
      lastMatch: dates.at(-1) ?? null,
      drawSize: main.filter((c) => /^Round 1$/.test(c.round?.displayName ?? "")).length * 2 || null,
      state: e.status?.type?.state ?? "pre",
      champion: winner ? player(winner) : null,
      runnerUp: loser ? player(loser) : null,
      finalScore: done ? setScores(final) : null,
      finalNote: done ? final.notes?.[0]?.text ?? null : null,
    };
  });

  const missing = out.tours[tour].filter((t) => !t.found).map((t) => t.name);
  if (missing.length) console.warn(`${tour}: not found on ESPN: ${missing.join(", ")}`);
}

await mkdir(new URL("../public/data/", import.meta.url), { recursive: true });
const file = new URL(`../public/data/season-${YEAR}.json`, import.meta.url);
await writeFile(file, JSON.stringify(out));
console.log(`wrote ${file.pathname}`);
