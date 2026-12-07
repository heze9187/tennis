import { useEffect, useMemo, useState, type ReactNode } from "react";
import { WorldMap } from "./components/WorldMap";
import { DrawView } from "./components/DrawView";
import { PlayerProfile } from "./components/PlayerProfile";
import { Avatar } from "./components/Avatar";
import { Marker } from "./components/Marker";
import { Calendar, ChevronLeft, ChevronRight, Close, Court, People } from "./components/Icons";
import { fmtRange, loadSeason, statusAt, tierInfo, titlesBy, playerColors, OTHER_COLOR, SURFACE_COLOR } from "./lib/season";
import type { PlayerRef, Season, Status, Tour, Tournament } from "./lib/types";

const YEAR = 2026;
const DAY = 86_400_000;
const seasonStart = Date.UTC(YEAR, 0, 1);
const seasonEnd = Date.UTC(YEAR, 11, 31);
const clampDay = (ms: number) => Math.min(Math.max(ms, seasonStart), seasonEnd);
const SIDEBAR = 392;

type T = Tournament & { status: Status };
type View = { kind: "home" } | { kind: "tournament"; eventId: string } | { kind: "player"; id: string };

export default function App() {
  const [season, setSeason] = useState<Season | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tour, setTour] = useState<Tour>(() => (localStorage.getItem("tour") as Tour) || "atp");
  const today = useMemo(() => new Date(), []);
  const [asOfMs, setAsOfMs] = useState(() => clampDay(today.getTime()));
  const [stack, setStack] = useState<View[]>([{ kind: "home" }]);
  const [drawOpen, setDrawOpen] = useState(false);
  const isMobile = useMedia("(max-width: 760px)");

  useEffect(() => {
    loadSeason(YEAR).then(setSeason).catch((e) => setError(String(e)));
  }, []);
  useEffect(() => localStorage.setItem("tour", tour), [tour]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const asOf = useMemo(() => new Date(asOfMs), [asOfMs]);
  const isNow = Math.abs(asOfMs - clampDay(today.getTime())) < DAY / 2;

  const tournaments: T[] = useMemo(
    () =>
      (season?.tours[tour] ?? [])
        .filter((t) => t.found)
        .map((t) => ({ ...t, status: statusAt(t, asOf) })),
    [season, tour, asOf],
  );
  const titles = useMemo(() => titlesBy(tournaments, asOf), [tournaments, asOf]);
  // Colours follow the whole season, not the timeline, so they stay put while dragging.
  const players = useMemo(() => playerColors((season?.tours[tour] ?? []).filter((t) => t.found)), [season, tour]);
  const colorOf = (id: string) => players.find((p) => p.id === id)?.color ?? OTHER_COLOR;

  const view = stack.at(-1)!;
  const selected = view.kind === "tournament" ? tournaments.find((t) => t.eventId === view.eventId) ?? null : null;
  const push = (v: View) => setStack((s) => [...s, v]);
  const pop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));

  const openTournament = (t: Tournament) => {
    setStack([{ kind: "home" }, { kind: "tournament", eventId: t.eventId }]);
    setDrawOpen(false);
  };
  const openPlayer = (id: string) => {
    setDrawOpen(false);
    push({ kind: "player", id });
  };
  const switchTour = (t: Tour) => {
    setTour(t);
    setStack([{ kind: "home" }]);
    setDrawOpen(false);
  };

  const playerRef = (id: string): PlayerRef | null => {
    for (const t of tournaments) {
      if (t.champion?.id === id) return t.champion;
      if (t.runnerUp?.id === id) return t.runnerUp;
    }
    return null;
  };

  const insets = isMobile ? { left: 0, top: 64, bottom: window.innerHeight * 0.5 } : { left: SIDEBAR + 16, top: 0, bottom: 96 };

  return (
    <div className={`app tour-${tour}`}>
      {season ? (
        <WorldMap
          tour={tour}
          tournaments={tournaments}
          selected={selected?.eventId ?? null}
          onSelect={openTournament}
          insets={insets}
          players={players}
          focusPlayer={view.kind === "player" ? view.id : null}
        />
      ) : (
        <div className="map-wrap map-loading">{error ?? "Loading the season…"}</div>
      )}

      <aside className="sidebar glass" aria-label="Season">
        <header className="sidebar-head">
          <div className="title-row">
            <div>
              <p className="eyebrow">{YEAR} Season</p>
              <h1>Tennis</h1>
            </div>
            <Segmented
              value={tour}
              options={[
                { value: "atp", label: "ATP" },
                { value: "wta", label: "WTA" },
              ]}
              onChange={(v) => switchTour(v as Tour)}
              label="Tour"
            />
          </div>
          {stack.length > 1 && (
            <button className="nav-back" onClick={pop}>
              <ChevronLeft size={17} />
              {stack.length > 2 ? "Back" : "Season"}
            </button>
          )}
        </header>

        <div className="sidebar-body" key={`${tour}-${stack.length}-${view.kind}`}>
          {view.kind === "player" ? (
            <PlayerProfile
              tour={tour}
              id={view.id}
              known={playerRef(view.id)}
              titles={titles.get(view.id) ?? []}
              color={colorOf(view.id)}
              onTournament={openTournament}
            />
          ) : selected ? (
            <TournamentDetail
              t={selected}
              tour={tour}
              onDraw={() => setDrawOpen(true)}
              onPlayer={openPlayer}
              titleCount={(id) => titles.get(id)?.length ?? 0}
            />
          ) : (
            <Home tour={tour} tournaments={tournaments} onOpen={openTournament} onPlayer={openPlayer} colorOf={colorOf} />
          )}
        </div>
      </aside>

      <Timeline
        asOfMs={asOfMs}
        setAsOfMs={setAsOfMs}
        isNow={isNow}
        onToday={() => setAsOfMs(clampDay(today.getTime()))}
        left={isMobile ? 0 : SIDEBAR + 16}
      />

      {drawOpen && selected && (
        <div className="sheet-backdrop" onClick={() => setDrawOpen(false)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={`${selected.name} draw`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grabber" aria-hidden />
            <header className="sheet-head">
              <div>
                <p className="eyebrow" style={{ color: tierInfo(selected.tier).color }}>
                  {tierInfo(selected.tier).label(tour)} · {tour === "atp" ? "Men’s" : "Women’s"} Singles
                </p>
                <h2>{selected.name}</h2>
                <p className="secondary">
                  {selected.city} · {fmtRange(selected)}
                </p>
              </div>
              <button className="icon-btn" onClick={() => setDrawOpen(false)} aria-label="Close">
                <Close />
              </button>
            </header>
            <DrawView
              tour={tour}
              tournament={selected}
              asOf={isNow ? null : new Date(asOfMs + DAY - 1)}
              live={isNow && selected.status === "live"}
              onPlayer={openPlayer}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- building blocks ---------------- */

function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

function Segmented({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  label: string;
}) {
  const i = options.findIndex((o) => o.value === value);
  return (
    <div className="segmented" role="radiogroup" aria-label={label} style={{ ["--n" as string]: options.length }}>
      <span className="segmented-thumb" style={{ transform: `translateX(${i * 100}%)` }} aria-hidden />
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Section({ title, children, footer }: { title?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="section">
      {title && <h3 className="section-title">{title}</h3>}
      <div className="group">{children}</div>
      {footer && <p className="section-footer">{footer}</p>}
    </section>
  );
}

function Row({
  onClick,
  leading,
  title,
  subtitle,
  trailing,
}: {
  onClick?: () => void;
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <button className="row" onClick={onClick}>
      {leading && <span className="row-leading">{leading}</span>}
      <span className="row-text">
        <span className="row-title">{title}</span>
        {subtitle && <span className="row-subtitle">{subtitle}</span>}
      </span>
      {trailing && <span className="row-trailing">{trailing}</span>}
      <ChevronRight className="chevron" />
    </button>
  );
}


/* ---------------- home ---------------- */

function Home({
  tour,
  tournaments,
  onOpen,
  onPlayer,
  colorOf,
}: {
  tour: Tour;
  tournaments: T[];
  onOpen: (t: Tournament) => void;
  onPlayer: (id: string) => void;
  colorOf: (id: string) => string;
}) {
  const live = tournaments.filter((t) => t.status === "live");
  const upcoming = tournaments
    .filter((t) => t.status === "upcoming")
    .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""))
    .slice(0, 4);
  const champions = tournaments
    .filter((t) => t.status === "completed" && t.champion)
    .sort((a, b) => (b.end ?? "").localeCompare(a.end ?? ""));
  const done = tournaments.filter((t) => t.status === "completed").length;

  return (
    <>
      {live.length > 0 ? (
        <Section title="Live Now">
          {live.map((t) => (
            <Row
              key={t.eventId}
              onClick={() => onOpen(t)}
              leading={<span className="live-dot" />}
              title={t.name}
              subtitle={`${t.city} · ${tierInfo(t.tier).label(tour)}`}
              trailing={<span className="badge-live">LIVE</span>}
            />
          ))}
        </Section>
      ) : (
        <div className="empty-card">
          <p className="empty-title">No matches in play</p>
          <p className="secondary">
            {upcoming[0]
              ? `${upcoming[0].name} begins ${fmtDay(upcoming[0].mainDrawStart)}.`
              : `${tournaments.length ? "The season is complete." : ""}`}{" "}
            Drag the timeline to revisit any week.
          </p>
          <div className="progress" aria-label={`${done} of ${tournaments.length} tournaments complete`}>
            <span style={{ width: `${(done / Math.max(tournaments.length, 1)) * 100}%` }} />
          </div>
          <p className="tertiary">
            {done} of {tournaments.length} tournaments complete
          </p>
        </div>
      )}

      {upcoming.length > 0 && (
        <Section title="Up Next">
          {upcoming.map((t) => (
            <Row
              key={t.eventId}
              onClick={() => onOpen(t)}
              leading={<Marker tier={t.tier} color={null} />}
              title={t.name}
              subtitle={`${t.city} · ${tierInfo(t.tier).label(tour)}`}
              trailing={<span className="secondary">{fmtDay(t.mainDrawStart)}</span>}
            />
          ))}
        </Section>
      )}

      {champions.length > 0 && (
        <Section title="Champions">
          {champions.map((t) => (
            <Row
              key={t.eventId}
              onClick={() => onPlayer(t.champion!.id)}
              leading={<Avatar id={t.champion!.id} name={t.champion!.name} size={36} />}
              title={t.champion!.name}
              subtitle={
                <>
                  <Marker tier={t.tier} color={colorOf(t.champion!.id)} /> {t.name}
                </>
              }
            />
          ))}
        </Section>
      )}

      <p className="credits">
        Live data from ESPN. Not affiliated with the ATP or WTA.
      </p>
    </>
  );
}

/* ---------------- tournament ---------------- */

function TournamentDetail({
  t,
  tour,
  onDraw,
  onPlayer,
  titleCount,
}: {
  t: T;
  tour: Tour;
  onDraw: () => void;
  onPlayer: (id: string) => void;
  titleCount: (id: string) => number;
}) {
  const info = tierInfo(t.tier);
  return (
    <>
      <div className="hero">
        <p className="eyebrow" style={{ color: info.color }}>
          {info.label(tour)}
        </p>
        <h2 className="large-title">{t.name}</h2>
        <p className="secondary">
          {t.city}, {t.country}
        </p>
        {t.status === "live" && <span className="badge-live big">LIVE</span>}
      </div>

      <div className="group info-list">
        <div className="info-row">
          <Calendar className="info-icon" />
          <span>Dates</span>
          <span className="secondary">{fmtRange(t)}</span>
        </div>
        <div className="info-row">
          <Court className="info-icon" />
          <span>Surface</span>
          <span className="secondary">
            <span className="surface-swatch" style={{ background: SURFACE_COLOR[t.surface] }} />
            {t.surface}
            {t.indoor ? ", indoor" : ""}
          </span>
        </div>
        <div className="info-row">
          <People className="info-icon" />
          <span>Draw</span>
          <span className="secondary">{t.drawSize ? `${t.drawSize} players` : t.tier === "FINALS" ? "8 players" : "To be announced"}</span>
        </div>
      </div>

      {t.status === "completed" && t.champion && (
        <Section title="Champion">
          <button className="champion-card" onClick={() => onPlayer(t.champion!.id)}>
            <Avatar id={t.champion.id} name={t.champion.name} size={64} />
            <span className="champion-text">
              <span className="champion-name">{t.champion.name}</span>
              <span className="secondary">
                {t.champion.country}
                {titleCount(t.champion.id) > 1 && ` · ${titleCount(t.champion.id)} titles this year`}
              </span>
            </span>
            <ChevronRight className="chevron" />
          </button>
          {t.runnerUp && (
            <div className="final-score">
              <span className="secondary">Final</span>
              <span className="score">{t.finalScore}</span>
              <span className="secondary">
                vs{" "}
                <button className="inline-link" onClick={() => onPlayer(t.runnerUp!.id)}>
                  {t.runnerUp.name}
                </button>
                {t.finalNote && /w\/o/i.test(t.finalNote) ? " · walkover" : t.finalNote && /ret/i.test(t.finalNote) ? " · retired" : ""}
              </span>
            </div>
          )}
        </Section>
      )}

      <button className="btn-primary" onClick={onDraw}>
        {t.status === "live" ? "Show Live Draw" : "Show Draw"}
      </button>
      {t.status === "upcoming" && <p className="section-footer center">The draw is usually published a few days before play begins.</p>}
    </>
  );
}

/* ---------------- timeline ---------------- */

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

function Timeline({
  asOfMs,
  setAsOfMs,
  isNow,
  onToday,
  left,
}: {
  asOfMs: number;
  setAsOfMs: (f: (v: number) => number) => void;
  isNow: boolean;
  onToday: () => void;
  left: number;
}) {
  const pct = ((asOfMs - seasonStart) / (seasonEnd - seasonStart)) * 100;
  return (
    <div className="timeline-wrap" style={{ left }}>
      <div className="timeline glass">
        <button className="icon-btn plain" onClick={() => setAsOfMs((v) => clampDay(v - 7 * DAY))} aria-label="Previous week">
          <ChevronLeft size={16} />
        </button>
        <div className="timeline-track">
          <input
            type="range"
            min={seasonStart}
            max={seasonEnd}
            step={DAY}
            value={asOfMs}
            onChange={(e) => setAsOfMs(() => Number(e.target.value))}
            aria-label="Date in the season"
            style={{ ["--pct" as string]: `${pct}%` }}
          />
          <div className="months" aria-hidden>
            {MONTHS.map((m, i) => (
              <span key={i}>{m}</span>
            ))}
          </div>
        </div>
        <button className="icon-btn plain" onClick={() => setAsOfMs((v) => clampDay(v + 7 * DAY))} aria-label="Next week">
          <ChevronRight size={16} />
        </button>
        <div className="timeline-date">
          <span className="date-main">
            {new Date(asOfMs).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })}
          </span>
          {isNow ? (
            <span className="date-sub">Today</span>
          ) : (
            <button className="date-sub link" onClick={onToday}>
              Return to Today
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function fmtDay(iso?: string) {
  if (!iso) return "soon";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}
