import { useEffect, useState } from "react";
import { fetchAthlete, fetchRankings } from "../lib/espn";
import type { Athlete, PlayerRef, RankingRow, Tour, Tournament } from "../lib/types";
import { tierInfo } from "../lib/season";

interface Props {
  tour: Tour;
  id: string;
  /** what we already know from the season file (name, flag) */
  known?: PlayerRef | null;
  titles: Tournament[];
  onTournament: (t: Tournament) => void;
}

export function PlayerProfile({ tour, id, known, titles, onTournament }: Props) {
  const [a, setA] = useState<Athlete | null>(null);
  const [rank, setRank] = useState<RankingRow | null | undefined>(undefined);
  const [imgOk, setImgOk] = useState(true);

  useEffect(() => {
    setA(null);
    setRank(undefined);
    setImgOk(true);
    fetchAthlete(tour, id).then(setA).catch(() => setA(null));
    fetchRankings(tour)
      .then((r) => setRank(r.get(id) ?? null))
      .catch(() => setRank(null));
  }, [tour, id]);

  const name = a?.name ?? known?.name ?? "Player";
  const flag = known?.flag;
  const headshot = `https://a.espncdn.com/i/headshots/tennis/players/full/${id}.png`;
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

  return (
    <div className="profile">
      <div className={`profile-hero ${tour}`}>
        {imgOk ? (
          <img className="headshot" src={headshot} alt={name} onError={() => setImgOk(false)} />
        ) : (
          <div className="headshot initials">{initials}</div>
        )}
        <div>
          <h3>
            {flag && <img className="flag big" src={flag} alt={known?.country} />} {name}
          </h3>
          <div className="profile-rank">
            {rank === undefined ? (
              <span className="muted">Loading ranking…</span>
            ) : rank ? (
              <>
                <strong>#{rank.rank}</strong> {tour.toUpperCase()} ranking ·{" "}
                {rank.points.toLocaleString()} pts
              </>
            ) : (
              <span className="muted">Outside the top 150</span>
            )}
          </div>
          {known?.country && <div className="muted small">{known.country}</div>}
        </div>
      </div>

      <dl className="facts">
        {a?.age != null && (
          <Fact label="Age" value={`${a.age}${a.dob ? ` (born ${fmtDob(a.dob)})` : ""}`} />
        )}
        {a?.birthPlace && <Fact label="Birthplace" value={a.birthPlace} />}
        {a?.height && <Fact label="Height" value={a.height} />}
        {a?.hand && <Fact label="Plays" value={`${a.hand}-handed`} />}
        {a?.turnedPro && <Fact label="Turned pro" value={String(a.turnedPro)} />}
        <Fact label="Titles this season" value={String(titles.length)} />
      </dl>

      {titles.length > 0 && (
        <ul className="titles">
          {titles.map((t) => (
            <li key={t.eventId}>
              <button onClick={() => onTournament(t)}>
                <span className="dot" style={{ background: tierInfo(t.tier).color }} />
                <span className="t-name">{t.name}</span>
                <span className="muted small">{tierInfo(t.tier).label(tour)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {a?.espnUrl && (
        <a className="ext" href={a.espnUrl} target="_blank" rel="noreferrer">
          Full player card on ESPN ↗
        </a>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

function fmtDob(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}
