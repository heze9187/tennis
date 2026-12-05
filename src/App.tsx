import { useEffect, useMemo, useState } from "react";
import { WorldMap } from "./components/WorldMap";
import { DrawView } from "./components/DrawView";
import { PlayerProfile } from "./components/PlayerProfile";
import { fmtRange, loadSeason, statusAt, tierInfo, titlesBy, SURFACE_COLOR } from "./lib/season";
import type { PlayerRef, Season, Status, Tour, Tournament } from "./lib/types";

const YEAR = 2026;
const DAY = 86_400_000;
const seasonStart = Date.UTC(YEAR, 0, 1);
const seasonEnd = Date.UTC(YEAR, 11, 31);

type Panel =
  | { kind: "tournament"; eventId: string }
  | { kind: "player"; id: string; from?: string }
  | null;

export default function App() {
  const [season, setSeason] = useState<Season | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tour, setTour] = useState<Tour>(() => (localStorage.getItem("tour") as Tour) || "atp");
  const today = useMemo(() => new Date(), []);
  const clampDay = (ms: number) => Math.min(Math.max(ms, seasonStart), seasonEnd);
  const [asOfMs, setAsOfMs] = useState(() => clampDay(today.getTime()));
  const [panel, setPanel] = useState<Panel>(null);
  const [drawOpen, setDrawOpen] = useState(false);

  useEffect(() => {
    loadSeason(YEAR).then(setSeason).catch((e) => setError(String(e)));
  }, []);
  useEffect(() => localStorage.setItem("tour", tour), [tour]);

  const asOf = useMemo(() => new Date(asOfMs), [asOfMs]);
  const isNow = Math.abs(asOfMs - clampDay(today.getTime())) < DAY / 2;

  const tournaments = useMemo(
    () =>
      (season?.tours[tour] ?? [])
        .filter((t) => t.found)
        .map((t) => ({ ...t, status: statusAt(t, asOf) as Status })),
    [season, tour, asOf],
  );
  const titles = useMemo(() => titlesBy(tournaments, asOf), [tournaments, asOf]);

  const live = tournaments.filter((t) => t.status === "live");
  const upcoming = tournaments
    .filter((t) => t.status === "upcoming")
    .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""))
    .slice(0, 5);
  const recent = tournaments
    .filter((t) => t.status === "completed" && t.champion)
    .sort((a, b) => (b.end ?? "").localeCompare(a.end ?? ""));

  const selected =
    panel?.kind === "tournament" ? tournaments.find((t) => t.eventId === panel.eventId) ?? null : null;

  const openTournament = (t: Tournament) => {
    setPanel({ kind: "tournament", eventId: t.eventId });
    setDrawOpen(statusAt(t, asOf) === "live");
  };
  const openPlayer = (id: string) => {
    setPanel({ kind: "player", id, from: selected?.eventId });
    setDrawOpen(false);
  };

  const switchTour = (t: Tour) => {
    setTour(t);
    setPanel(null);
    setDrawOpen(false);
  };

  const playerRef = (id: string): PlayerRef | null => {
    for (const t of tournaments) {
      if (t.champion?.id === id) return t.champion;
      if (t.runnerUp?.id === id) return t.runnerUp;
    }
    return null;
  };

  return (
    <div className={`app tour-${tour}`}>
      <header className="top">
        <div className="brand">
          <span className="ball" aria-hidden />
          <div>
            <h1>Tennis World Tour</h1>
            <p className="muted small">{YEAR} season · Grand Slams, Finals, 1000s, 500s and 250s</p>
          </div>
        </div>

        <div className="tour-toggle" role="radiogroup" aria-label="Tour">
          {(["atp", "wta"] as Tour[]).map((t) => (
            <button key={t} role="radio" aria-checked={tour === t} className={tour === t ? "on" : ""} onClick={() => switchTour(t)}>
              {t.toUpperCase()}
            </button>
          ))}
          <span className={`knob ${tour}`} aria-hidden />
        </div>
      </header>

      <section className="timeline">
        <button onClick={() => setAsOfMs((v) => clampDay(v - 7 * DAY))} aria-label="Back one week">
          ‹
        </button>
        <input
          type="range"
          min={seasonStart}
          max={seasonEnd}
          step={DAY}
          value={asOfMs}
          onChange={(e) => setAsOfMs(Number(e.target.value))}
          aria-label="Season date"
        />
        <button onClick={() => setAsOfMs((v) => clampDay(v + 7 * DAY))} aria-label="Forward one week">
          ›
        </button>
        <div className="asof">
          <strong>{asOf.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</strong>
          {isNow ? (
            <span className="now-tag">TODAY</span>
          ) : (
            <button className="link" onClick={() => setAsOfMs(clampDay(today.getTime()))}>
              Back to today
            </button>
          )}
        </div>
      </section>

      {error && <p className="error">{error}</p>}

      <main className="layout">
        <div className="map-col">
          {season ? (
            <WorldMap tour={tour} tournaments={tournaments} selected={selected?.eventId ?? null} onSelect={openTournament} />
          ) : (
            <div className="map-loading muted">Loading season…</div>
          )}
          {!isNow && <div className="travel-banner">Time travel: the map, winners and draws are shown as they stood on this date.</div>}
        </div>

        <aside className="side">
          {panel?.kind === "player" ? (
            <>
              <button
                className="back"
                onClick={() => setPanel(panel.from ? { kind: "tournament", eventId: panel.from } : null)}
              >
                ‹ Back
              </button>
              <PlayerProfile
                tour={tour}
                id={panel.id}
                known={playerRef(panel.id)}
                titles={titles.get(panel.id) ?? []}
                onTournament={openTournament}
              />
            </>
          ) : selected ? (
            <TournamentCard
              t={selected}
              tour={tour}
              onBack={() => setPanel(null)}
              onDraw={() => setDrawOpen(true)}
              onPlayer={openPlayer}
              titleCount={(id) => titles.get(id)?.length ?? 0}
            />
          ) : (
            <Overview
              tour={tour}
              live={live}
              upcoming={upcoming}
              recent={recent}
              onOpen={openTournament}
              onPlayer={openPlayer}
            />
          )}
        </aside>
      </main>

      {drawOpen && selected && (
        <div className="sheet" role="dialog" aria-label={`${selected.name} draw`}>
          <div className="sheet-head">
            <div>
              <span className="tier-pill" style={{ background: tierInfo(selected.tier).color }}>
                {tierInfo(selected.tier).label(tour)}
              </span>
              <h2>{selected.name}</h2>
              <span className="muted small">
                {selected.city} · {fmtRange(selected)} · {tour === "atp" ? "Men's" : "Women's"} singles
              </span>
            </div>
            <button className="close" onClick={() => setDrawOpen(false)} aria-label="Close draw">
              ✕
            </button>
          </div>
          <DrawView
            tour={tour}
            tournament={selected}
            asOf={isNow ? null : new Date(asOfMs + DAY - 1)}
            live={isNow && selected.status === "live"}
            onPlayer={openPlayer}
          />
        </div>
      )}

      <footer className="foot muted small">
        Data: ESPN public tennis API (live draws, scores, players) · season snapshot{" "}
        {season ? new Date(season.generatedAt).toLocaleDateString() : "…"}. Not affiliated with the ATP or WTA.
      </footer>
    </div>
  );
}

function Overview(props: {
  tour: Tour;
  live: (Tournament & { status: Status })[];
  upcoming: Tournament[];
  recent: Tournament[];
  onOpen: (t: Tournament) => void;
  onPlayer: (id: string) => void;
}) {
  const { tour, live, upcoming, recent, onOpen, onPlayer } = props;
  return (
    <div className="overview">
      <h3>
        <span className="live-dot-inline" /> Live now
      </h3>
      {live.length ? (
        <ul className="tlist">
          {live.map((t) => (
            <TRow key={t.eventId} t={t} tour={tour} onOpen={onOpen} extra={<span className="live-tag">LIVE</span>} />
          ))}
        </ul>
      ) : (
        <p className="muted small">No {tour.toUpperCase()} tour-level tournament is in progress on this date.</p>
      )}

      {upcoming.length > 0 && (
        <>
          <h3>Up next</h3>
          <ul className="tlist">
            {upcoming.map((t) => (
              <TRow key={t.eventId} t={t} tour={tour} onOpen={onOpen} extra={<span className="muted small">{fmtRange(t)}</span>} />
            ))}
          </ul>
        </>
      )}

      {recent.length > 0 && (
        <>
          <h3>Champions</h3>
          <ul className="tlist champs">
            {recent.map((t) => (
              <li key={t.eventId}>
                <button className="row" onClick={() => onOpen(t)}>
                  <span className="dot" style={{ background: tierInfo(t.tier).color }} />
                  <span className="t-name">{t.name}</span>
                </button>
                <button className="champ" onClick={() => onPlayer(t.champion!.id)}>
                  {t.champion!.flag && <img className="flag" src={t.champion!.flag} alt="" />}
                  <span className="ellipsis">{t.champion!.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function TRow({ t, tour, onOpen, extra }: { t: Tournament; tour: Tour; onOpen: (t: Tournament) => void; extra?: React.ReactNode }) {
  return (
    <li>
      <button className="row" onClick={() => onOpen(t)}>
        <span className="dot" style={{ background: tierInfo(t.tier).color }} />
        <span className="t-name">
          {t.name}
          <span className="muted small"> · {t.city} · {tierInfo(t.tier).label(tour)}</span>
        </span>
        {extra}
      </button>
    </li>
  );
}

function TournamentCard(props: {
  t: Tournament & { status: Status };
  tour: Tour;
  onBack: () => void;
  onDraw: () => void;
  onPlayer: (id: string) => void;
  titleCount: (id: string) => number;
}) {
  const { t, tour, onBack, onDraw, onPlayer, titleCount } = props;
  const info = tierInfo(t.tier);
  return (
    <div className="tcard">
      <button className="back" onClick={onBack}>
        ‹ All tournaments
      </button>
      <span className="tier-pill" style={{ background: info.color }}>
        {info.label(tour)}
      </span>
      <h2>{t.name}</h2>
      <p className="muted">
        {t.city}, {t.country}
      </p>
      <div className="chips static">
        <span style={{ borderColor: SURFACE_COLOR[t.surface] }}>
          {t.surface}
          {t.indoor ? " · indoor" : ""}
        </span>
        <span>{fmtRange(t)}</span>
        {t.drawSize ? <span>{t.drawSize}-player draw</span> : null}
        <span className={`status ${t.status}`}>{t.status === "live" ? "LIVE" : t.status === "completed" ? "Completed" : "Upcoming"}</span>
      </div>

      {t.status === "completed" && t.champion && (
        <div className="final">
          <div className="final-label">Champion</div>
          <button className="champion" onClick={() => onPlayer(t.champion!.id)}>
            <img
              className="headshot sm"
              src={`https://a.espncdn.com/i/headshots/tennis/players/full/${t.champion.id}.png`}
              alt=""
              onError={(e) => ((e.target as HTMLImageElement).style.visibility = "hidden")}
            />
            <span>
              <strong>
                {t.champion.flag && <img className="flag" src={t.champion.flag} alt="" />} {t.champion.name}
              </strong>
              <span className="muted small">
                {titleCount(t.champion.id)} title{titleCount(t.champion.id) === 1 ? "" : "s"} this season · view profile ›
              </span>
            </span>
          </button>
          {t.runnerUp && (
            <p className="small">
              def.{" "}
              <button className="link" onClick={() => onPlayer(t.runnerUp!.id)}>
                {t.runnerUp.name}
              </button>{" "}
              <span className="score">{t.finalScore}</span>
              {t.finalNote && /ret|w\/o/i.test(t.finalNote) ? <span className="muted"> ({/w\/o/i.test(t.finalNote) ? "walkover" : "retired"})</span> : null}
            </p>
          )}
        </div>
      )}

      <button className="primary" onClick={onDraw}>
        {t.status === "live" ? "Open live draw & scores" : t.status === "completed" ? "View the full draw" : "View draw"}
      </button>
    </div>
  );
}
