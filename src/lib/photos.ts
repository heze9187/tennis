// Player photos. ESPN only has headshots for some players, so the rest come
// from Wikipedia (freely licensed images on Wikimedia Commons).
//
// Order of lookup for a player:
//   1. public/data/photos.json, prebuilt by `npm run photos`
//   2. ESPN's headshot CDN
//   3. Wikipedia, looked up by name in batches of up to 50 players per request
// Results of 3 are cached in localStorage so a player is only looked up once.

import { headshotUrl } from "./espn";

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const CACHE_KEY = "photos.v1";
const CACHE_DAYS = 14;

type Entry = { url: string | null; at: number };

let prebuilt: Promise<Record<string, string | null>> | null = null;
function loadPrebuilt() {
  prebuilt ??= fetch(`${import.meta.env.BASE_URL}data/photos.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return prebuilt;
}

function readCache(): Record<string, Entry> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}");
  } catch {
    return {};
  }
}
function writeCache(id: string, url: string | null) {
  const c = readCache();
  c[id] = { url, at: Date.now() };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch {
    /* storage full or blocked: lookups just repeat next visit */
  }
}

/** Wikipedia titles to try for a player, most specific first. */
export function wikiTitles(name: string) {
  return [`${name} (tennis)`, name];
}

/** From a batched pageimages+description response, the photo for `name`, if any. */
export function pickWikiPhoto(data: any, name: string): string | null {
  const pages: any[] = data?.query?.pages ?? [];
  // Map each requested title through normalisation and redirects to its page.
  const alias = new Map<string, string>();
  for (const n of data?.query?.normalized ?? []) alias.set(n.from, n.to);
  for (const r of data?.query?.redirects ?? []) alias.set(r.from, r.to);
  const resolve = (t: string) => {
    for (let i = 0; i < 3 && alias.has(t); i++) t = alias.get(t)!;
    return t;
  };
  for (const title of wikiTitles(name)) {
    const page = pages.find((p) => p.title === resolve(title));
    if (!page || page.missing || !page.thumbnail?.source) continue;
    // Only accept tennis players, so a namesake's photo never slips in.
    if (!/tennis/i.test(page.description ?? "")) continue;
    return page.thumbnail.source;
  }
  return null;
}

export function wikiQueryUrl(names: string[]) {
  const titles = names.flatMap(wikiTitles).join("|");
  const q = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    origin: "*",
    redirects: "1",
    prop: "pageimages|description",
    piprop: "thumbnail",
    pithumbsize: "240",
    pilimit: "max",
    titles,
  });
  return `${WIKI_API}?${q}`;
}

// Collect lookups made in the same moment into one request.
let queue: { id: string; name: string; done: (u: string | null) => void }[] = [];
let timer: number | null = null;
const inflight = new Map<string, Promise<string | null>>();

function flush() {
  timer = null;
  const batch = queue;
  queue = [];
  // 2 titles per player, and the API takes 50 titles per request.
  for (let i = 0; i < batch.length; i += 25) {
    const part = batch.slice(i, i + 25);
    fetch(wikiQueryUrl(part.map((p) => p.name)))
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) =>
        part.forEach((p) => {
          const url = pickWikiPhoto(data, p.name);
          writeCache(p.id, url);
          p.done(url);
        }),
      )
      // Network trouble: give up for now without caching, so it is retried later.
      .catch(() => part.forEach((p) => p.done(null)));
  }
}

function wikiPhoto(id: string, name: string): Promise<string | null> {
  if (!inflight.has(id)) {
    inflight.set(
      id,
      new Promise((done) => {
        queue.push({ id, name, done });
        timer ??= window.setTimeout(flush, 30);
      }),
    );
  }
  return inflight.get(id)!;
}

/**
 * The first photo to try for a player: the prebuilt answer, a cached
 * Wikipedia answer, or else ESPN's headshot. null means no photo is known.
 */
export async function firstPhoto(id: string): Promise<string | null> {
  const pre = await loadPrebuilt();
  if (id in pre) return pre[id];
  // Something is cached only after ESPN had no headshot.
  const cached = readCache()[id];
  if (cached && Date.now() - cached.at < CACHE_DAYS * 86_400_000) return cached.url;
  return headshotUrl(id);
}

/** The next photo to try once `failed` would not load, or null to give up. */
export async function nextPhoto(id: string, name: string, failed: string): Promise<string | null> {
  if (failed !== headshotUrl(id)) return null;
  return wikiPhoto(id, name);
}
