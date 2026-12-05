# Tennis World Tour

An interactive world map of the ATP and WTA seasons: every Grand Slam, the Finals,
and all 1000, 500 and 250 tournaments.

- **World map** with a marker per tournament, coloured by tier. Tournaments in progress pulse.
  Zoom with the wheel, drag to pan, or jump to Europe, the Americas or Asia-Pacific.
- **ATP / WTA toggle.**
- **Champions:** for every finished tournament this season, the singles champion, the final score,
  and a player profile (photo, current ranking, age, birthplace, height, plays, titles this season).
- **Live draws:** click an ongoing tournament to open its singles draw with scores. It refreshes every 30 seconds.
- **Season timeline:** drag the date slider to see the map, champions and draws as they stood on any
  day of the season (a "time travel" mode with no spoilers).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/ (works on any static host)
```

## Data

| What | Where it comes from |
| --- | --- |
| Tier, surface, city and coordinates | `src/data/catalog.json`, curated from the official 2026 calendars (ATP: 9 × 1000, 16 × 500, 29 × 250; WTA: 10 × 1000, 17 × 500, 22 × 250). |
| Dates, champions, finals | `public/data/season-2026.json`, generated from ESPN by `npm run season` |
| Live draws, scores, player bios and rankings | ESPN's public tennis API, fetched by the browser at runtime |

Refresh the season snapshot (for example once a day during the season) with:

```bash
npm run season          # current year
node scripts/build-season.mjs 2027
```

For a new season, update the ESPN ids in `src/data/catalog.json` to match that year's calendar.
Then change `YEAR` in `src/App.tsx`.

Notes:

- ESPN's API is unofficial and undocumented, so it may change without notice.
- ESPN does not publish draw positions. The bracket is rebuilt from the results, working back from
  the latest round. In a draw that is still in progress, the deepest round is placed by seeding
  until the next round is scheduled.
- Singles only for now.
