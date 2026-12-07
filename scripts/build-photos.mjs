// Builds public/data/photos.json: a photo for every champion and runner-up
// in the season file, so the site does not have to look them up live.
// ESPN's headshot is used when it exists, otherwise the player's photo on
// Wikipedia (freely licensed, from Wikimedia Commons).
//
// The file maps an ESPN player id to an image URL, or to null when neither
// source has a photo. Players whose lookup failed are left out, so the site
// tries them live.
//
// Usage: node scripts/build-photos.mjs [year]
// The Wikipedia matching mirrors src/lib/photos.ts; keep the two in step.
import { readFile, writeFile } from "node:fs/promises";

const YEAR = Number(process.argv[2] ?? new Date().getFullYear());
const HEADSHOT = "https://a.espncdn.com/i/headshots/tennis/players/full";
const WIKI_API = "https://en.wikipedia.org/w/api.php";
// Wikimedia asks automated clients to identify themselves.
const UA = "tennis-world-tour/0.1 (season photo build script)";

const season = JSON.parse(await readFile(new URL(`../public/data/season-${YEAR}.json`, import.meta.url), "utf8"));
const file = new URL("../public/data/photos.json", import.meta.url);
const previous = await readFile(file, "utf8").then(JSON.parse).catch(() => ({}));

const players = new Map();
for (const tour of Object.values(season.tours))
  for (const t of tour) for (const p of [t.champion, t.runnerUp]) if (p) players.set(p.id, p.name);

const wikiTitles = (name) => [`${name} (tennis)`, name];

function pickWikiPhoto(data, name) {
  const pages = data?.query?.pages ?? [];
  const alias = new Map();
  for (const n of data?.query?.normalized ?? []) alias.set(n.from, n.to);
  for (const r of data?.query?.redirects ?? []) alias.set(r.from, r.to);
  const resolve = (t) => {
    for (let i = 0; i < 3 && alias.has(t); i++) t = alias.get(t);
    return t;
  };
  for (const title of wikiTitles(name)) {
    const page = pages.find((p) => p.title === resolve(title));
    if (!page || page.missing || !page.thumbnail?.source) continue;
    if (!/tennis/i.test(page.description ?? "")) continue;
    return page.thumbnail.source;
  }
  return null;
}

async function fetchRetry(url, init, tries = 4) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, init).catch((e) => e);
    if (res instanceof Response && (res.ok || res.status === 404)) return res;
    if (i >= tries - 1) throw new Error(res instanceof Response ? `${res.status} ${url.slice(0, 80)}` : String(res));
    await new Promise((r) => setTimeout(r, 2000 * 2 ** i));
  }
}

const out = {};
const needWiki = [];
for (const [id, name] of players) {
  const res = await fetchRetry(`${HEADSHOT}/${id}.png`, { method: "HEAD" });
  if (res.ok) out[id] = `${HEADSHOT}/${id}.png`;
  else needWiki.push([id, name]);
}
console.log(`${players.size} players: ${players.size - needWiki.length} ESPN headshots, ${needWiki.length} to look up on Wikipedia`);

let found = 0;
let failed = 0;
for (let i = 0; i < needWiki.length; i += 25) {
  const part = needWiki.slice(i, i + 25);
  const q = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    redirects: "1",
    prop: "pageimages|description",
    piprop: "thumbnail",
    pithumbsize: "240",
    pilimit: "max",
    titles: part.flatMap(([, n]) => wikiTitles(n)).join("|"),
  });
  try {
    const res = await fetchRetry(`${WIKI_API}?${q}`, { headers: { "User-Agent": UA } });
    const data = await res.json();
    for (const [id, name] of part) {
      out[id] = pickWikiPhoto(data, name);
      if (out[id]) found++;
    }
  } catch (err) {
    console.warn(`Wikipedia lookup failed (${err.message}); keeping earlier answers for ${part.length} players`);
    failed += part.length;
    for (const [id] of part) if (id in previous) out[id] = previous[id];
  }
  await new Promise((r) => setTimeout(r, 1000));
}

const none = needWiki.filter(([id]) => out[id] === null).map(([, n]) => n);
console.log(`Wikipedia: ${found} photos found, ${none.length} without a photo, ${failed} not looked up`);
if (none.length) console.log(`No photo: ${none.join(", ")}`);
await writeFile(file, JSON.stringify(out, null, 0));
console.log(`wrote ${file.pathname}`);
