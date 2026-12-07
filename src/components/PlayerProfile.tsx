import { useEffect, useState } from "react";
import { fetchAthlete, fetchCareerTitles, fetchRankings } from "../lib/espn";
import type { Athlete, PlayerRef, RankingRow, Tour, Tournament } from "../lib/types";
import { tierInfo } from "../lib/season";
import { Marker } from "./Marker";
import { Avatar } from "./Avatar";
import { ChevronRight, ExternalLink } from "./Icons";

interface Props {
  tour: Tour;
  id: string;
  /** what we already know from the season file (name, flag) */
  known?: PlayerRef | null;
  titles: Tournament[];
  /** The player's colour on the map. */
  color: string;
  onTournament: (t: Tournament) => void;
}

export function PlayerProfile({ tour, id, known, titles, color, onTournament }: Props) {
  const [a, setA] = useState<Athlete | null>(null);
  const [rank, setRank] = useState<RankingRow | null | undefined>(undefined);
  // undefined while loading, null when ESPN has no figure.
  const [career, setCareer] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    setA(null);
    setRank(undefined);
    setCareer(undefined);
    fetchCareerTitles(tour, id)
      .then((n) => setCareer(n))
      .catch(() => setCareer(null));
    fetchAthlete(tour, id).then(setA).catch(() => setA(null));
    fetchRankings(tour)
      .then((r) => setRank(r.get(id) ?? null))
      .catch(() => setRank(null));
  }, [tour, id]);

  const name = a?.name ?? known?.name ?? "Player";
  const facts: [string, string][] = [];
  if (a?.age != null) facts.push(["Age", `${a.age}`]);
  if (a?.dob) facts.push(["Born", fmtDob(a.dob)]);
  if (a?.birthPlace) facts.push(["Birthplace", a.birthPlace]);
  if (a?.height) facts.push(["Height", a.height]);
  if (a?.hand) facts.push(["Plays", `${a.hand}-handed`]);
  if (a?.turnedPro) facts.push(["Turned Pro", String(a.turnedPro)]);

  return (
    <div className="profile">
      <div className="profile-hero">
        <Avatar id={id} name={name} size={104} />
        <h2 className="large-title">{name}</h2>
        {known?.country && (
          <p className="secondary country">
            {known.flag && <img className="flag" src={known.flag} alt="" />}
            {known.country}
          </p>
        )}
      </div>

      <div className="stats">
        <Stat label="Ranking" value={rank === undefined ? "…" : rank ? `#${rank.rank}` : "—"} accent />
        <Stat label="Points" value={rank === undefined ? "…" : rank ? rank.points.toLocaleString() : "—"} />
        <Stat label="Season Titles" value={String(titles.length)} />
        <Stat
          label="Career Titles"
          // ESPN can lag a just-finished final, so never show fewer than this season's count.
          value={career === undefined ? "…" : career === null ? "—" : String(Math.max(career, titles.length))}
        />
      </div>

      {facts.length > 0 && (
        <section className="section">
          <h3 className="section-title">Profile</h3>
          <dl className="group facts">
            {facts.map(([k, v]) => (
              <div className="fact" key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {titles.length > 0 && (
        <section className="section">
          <h3 className="section-title">Titles This Season</h3>
          <div className="group">
            {titles.map((t) => (
              <button className="row" key={t.eventId} onClick={() => onTournament(t)}>
                <span className="row-leading">
                  <Marker tier={t.tier} color={color} />
                </span>
                <span className="row-text">
                  <span className="row-title">{t.name}</span>
                  <span className="row-subtitle">
                    {tierInfo(t.tier).label(tour)} · {t.city}
                  </span>
                </span>
                <ChevronRight className="chevron" />
              </button>
            ))}
          </div>
        </section>
      )}

      {a?.espnUrl && (
        <a className="text-link" href={a.espnUrl} target="_blank" rel="noreferrer">
          Full career stats on ESPN <ExternalLink />
        </a>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="stat">
      <span className={`stat-value ${accent ? "accent" : ""}`}>{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

function fmtDob(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}
