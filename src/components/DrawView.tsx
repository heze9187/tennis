import { useEffect, useMemo, useState } from "react";
import { fetchDraw, placeholder } from "../lib/espn";
import type { Draw, Match, MatchSide, Tour, Tournament } from "../lib/types";

interface Props {
  tour: Tour;
  tournament: Tournament;
  /** null = live, otherwise show the draw as it stood at this moment */
  asOf: Date | null;
  live: boolean;
  onPlayer: (id: string) => void;
}

const REFRESH_MS = 30_000;

export function DrawView({ tour, tournament, asOf, live, onPlayer }: Props) {
  const [draw, setDraw] = useState<Draw | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startRound, setStartRound] = useState<number | null>(null);

  const day = useMemo(() => {
    // Any day inside the event returns the whole draw; pick the middle.
    const s = new Date(tournament.mainDrawStart ?? tournament.start ?? Date.now()).getTime();
    const e = new Date(tournament.lastMatch ?? tournament.end ?? Date.now()).getTime();
    return new Date((s + e) / 2);
  }, [tournament]);

  useEffect(() => {
    let cancelled = false;
    setDraw(null);
    setError(null);
    setStartRound(null);
    const load = () =>
      fetchDraw(tour, tournament.eventId, day, asOf)
        .then((d) => !cancelled && setDraw(d))
        .catch((e) => !cancelled && setError(String(e.message ?? e)));
    load();
    const timer = live ? setInterval(load, REFRESH_MS) : undefined;
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // asOf identity changes often while scrubbing; key on its day only.
  }, [tour, tournament.eventId, day, live, asOf?.toDateString()]);

  if (error) return <p className="draw-empty">{error}</p>;
  if (!draw) return <p className="draw-empty">Loading draw…</p>;
  if (!draw.rounds.length && !draw.groupStage.length)
    return <p className="draw-empty">The singles draw has not been published yet.</p>;

  // Big draws default to the last-16 onward; the chips reveal earlier rounds.
  const defaultStart = Math.max(0, draw.rounds.length - 4);
  const from = startRound ?? defaultStart;
  const shown = draw.rounds.slice(from);

  return (
    <div className="draw">
      <div className="draw-toolbar">
        {draw.rounds.length > 1 && (
          <div className="round-picker" role="group" aria-label="First round shown">
            {draw.rounds.map((r, i) => (
              <button key={r.name} className={i === from ? "on" : ""} onClick={() => setStartRound(i)}>
                {shortRound(r.name, r.matches.length)}
              </button>
            ))}
          </div>
        )}
        <span className="draw-status">
          {live ? (
            <>
              <span className="live-dot" /> Updated {new Date(draw.fetchedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
            </>
          ) : asOf ? (
            <>As of {asOf.toLocaleDateString(undefined, { month: "long", day: "numeric", timeZone: "UTC" })}</>
          ) : (
            "Final results"
          )}
        </span>
      </div>

      {draw.groupStage.length > 0 && (
        <section className="group-stage">
          <h4>Group stage</h4>
          <div className="group-grid">
            {draw.groupStage.map((m) => (
              <MatchCard key={m.id} match={m} onPlayer={onPlayer} />
            ))}
          </div>
        </section>
      )}

      {shown.length > 0 && (
        <div className="bracket" style={{ ["--rows" as string]: shown[0].matches.length }}>
          {shown.map((r) => (
            <div className="round" key={r.name}>
              <h4>{r.name}</h4>
              <div className="round-matches">
                {r.matches.map((m, i) => (
                  <div className="slot" key={m?.id ?? `${r.name}-${i}`}>
                    {m ? <MatchCard match={m} onPlayer={onPlayer} /> : <EmptyCard />}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function shortRound(name: string, matches: number) {
  if (name === "Final") return "F";
  if (name === "Semifinal") return "SF";
  if (name === "Quarterfinal") return "QF";
  return `R${matches * 2}`;
}

function EmptyCard() {
  const tbd = placeholder("TBD");
  return (
    <div className="match empty">
      <SideRow side={tbd} />
      <SideRow side={tbd} />
    </div>
  );
}

export function MatchCard({ match, onPlayer }: { match: Match; onPlayer: (id: string) => void }) {
  const when = new Date(match.date);
  return (
    <div className={`match ${match.state}`} title={match.note ?? ""}>
      <SideRow side={match.sides[0]} onPlayer={onPlayer} live={match.state === "in"} />
      <SideRow side={match.sides[1]} onPlayer={onPlayer} live={match.state === "in"} />
      <div className="match-meta">
        {match.state === "in" ? (
          <span className="badge-live">LIVE</span>
        ) : match.state === "pre" ? (
          <span>
            {when.toLocaleDateString(undefined, { month: "short", day: "numeric" })}{" "}
            {when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
          </span>
        ) : (
          <span>{/ret|w\/o|walkover/i.test(match.note ?? "") ? noteSuffix(match.note!) : ""}</span>
        )}
        {match.court && <span className="court">{match.court}</span>}
      </div>
    </div>
  );
}

function noteSuffix(note: string) {
  if (/w\/o|walkover/i.test(note)) return "Walkover";
  if (/ret/i.test(note)) return "Retired";
  return "";
}

function SideRow({ side, onPlayer, live }: { side: MatchSide; onPlayer?: (id: string) => void; live?: boolean }) {
  const clickable = !side.placeholder && onPlayer;
  return (
    <div className={`mside ${side.winner ? "won" : ""} ${side.placeholder ? "ph" : ""}`}>
      {side.flag ? <img className="flag" src={side.flag} alt={side.country} loading="lazy" /> : <span className="flag" />}
      {clickable ? (
        <button className="pname" onClick={() => onPlayer!(side.id)} title={side.name}>
          {side.name}
        </button>
      ) : (
        <span className="pname">{side.name}</span>
      )}
      {side.seed && <span className="seed">{side.seed}</span>}
      <span className="sets">
        {side.sets.map((s, i) => (
          <span key={i} className={`set ${s.won ? "w" : ""} ${live && i === side.sets.length - 1 ? "cur" : ""}`}>
            {s.games}
            {s.tiebreak != null && !s.won && <sup>{s.tiebreak}</sup>}
          </span>
        ))}
      </span>
    </div>
  );
}
