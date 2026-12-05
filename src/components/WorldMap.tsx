import { useEffect, useMemo, useRef, useState } from "react";
import { geoGraticule10, geoNaturalEarth1, geoPath } from "d3-geo";
import { select } from "d3-selection";
import "d3-transition";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { feature, mesh } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import type { Status, Tour, Tournament } from "../lib/types";
import { tierInfo, TIERS, fmtRange } from "../lib/season";

const W = 960;
const H = 520;

const REGIONS: { id: string; label: string; center: [number, number]; k: number }[] = [
  { id: "world", label: "World", center: [10, 15], k: 1 },
  { id: "europe", label: "Europe", center: [8, 48], k: 4.2 },
  { id: "americas", label: "Americas", center: [-85, 25], k: 2.2 },
  { id: "asia", label: "Asia-Pacific", center: [125, 5], k: 2 },
];

interface Props {
  tour: Tour;
  tournaments: (Tournament & { status: Status })[];
  selected: string | null;
  onSelect: (t: Tournament) => void;
}

export function WorldMap({ tour, tournaments, selected, onSelect }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown>>(null);
  const [k, setK] = useState(1);
  const [transform, setTransform] = useState("");
  const [hover, setHover] = useState<{ t: Tournament & { status: Status }; x: number; y: number } | null>(null);
  const [region, setRegion] = useState("world");

  const projection = useMemo(() => geoNaturalEarth1().fitExtent([[8, 8], [W - 8, H - 8]], { type: "Sphere" }), []);
  const path = useMemo(() => geoPath(projection), [projection]);

  const { land, borders } = useMemo(() => {
    const topo = world as any;
    return {
      land: feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection,
      borders: mesh(topo, topo.objects.countries, (a: any, b: any) => a !== b),
    };
  }, []);

  useEffect(() => {
    const svg = select(svgRef.current!);
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 14])
      .translateExtent([[0, 0], [W, H]])
      .on("zoom", (e) => {
        setTransform(e.transform.toString());
        setK(e.transform.k);
        setHover(null);
      });
    svg.call(z).on("dblclick.zoom", null);
    zoomRef.current = z;
  }, []);

  const goTo = (id: string) => {
    const r = REGIONS.find((x) => x.id === id)!;
    setRegion(id);
    const [x, y] = projection(r.center)!;
    const t = zoomIdentity.translate(W / 2, H / 2).scale(r.k).translate(-x, -y);
    select(svgRef.current!).transition().duration(750).call(zoomRef.current!.transform as any, t);
  };

  // Spread out tournaments sharing (nearly) the same location.
  const points = useMemo(() => {
    const groups = new Map<string, number>();
    const sorted = [...tournaments].sort((a, b) => order(a) - order(b));
    return sorted.map((t) => {
      const key = `${Math.round(t.lat * 2)}:${Math.round(t.lon * 2)}`;
      const n = groups.get(key) ?? 0;
      groups.set(key, n + 1);
      const [x, y] = projection([t.lon, t.lat])!;
      const angle = n * 2.4;
      const dist = n === 0 ? 0 : 7 + n * 1.5;
      return { t, x, y, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist };
    });
  }, [tournaments, projection]);

  return (
    <div className="map-wrap">
      <div className="map-regions" role="group" aria-label="Map region">
        {REGIONS.map((r) => (
          <button key={r.id} className={region === r.id ? "on" : ""} onClick={() => goTo(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="map" role="img" aria-label="World map of tournaments">
        <defs>
          <radialGradient id="ocean" cx="50%" cy="45%" r="70%">
            <stop offset="0%" stopColor="#14233f" />
            <stop offset="100%" stopColor="#0a1426" />
          </radialGradient>
        </defs>
        <g transform={transform}>
          <path d={path({ type: "Sphere" })!} fill="url(#ocean)" />
          <path d={path(geoGraticule10())!} className="graticule" strokeWidth={0.4 / k} />
          <path d={path(land)!} className="land" />
          <path d={path(borders)!} className="borders" strokeWidth={0.5 / k} />
          {points.map(({ t, x, y, dx, dy }) => {
            const info = tierInfo(t.tier);
            const r = (info.r * (t.status === "live" ? 1.25 : 1)) / Math.sqrt(k);
            const cx = x + dx / Math.sqrt(k);
            const cy = y + dy / Math.sqrt(k);
            const isSel = selected === t.eventId;
            return (
              <g
                key={t.eventId}
                className={`marker ${t.status} ${isSel ? "selected" : ""}`}
                transform={`translate(${cx},${cy})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(t);
                }}
                onMouseEnter={(e) => setHover({ t, x: e.clientX, y: e.clientY })}
                onMouseMove={(e) => setHover({ t, x: e.clientX, y: e.clientY })}
                onMouseLeave={() => setHover(null)}
                tabIndex={0}
                role="button"
                aria-label={`${t.name}, ${t.city}`}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(t)}
              >
                {t.status === "live" && (
                  <circle r={r} className="pulse" style={{ stroke: info.color }} strokeWidth={2 / Math.sqrt(k)} />
                )}
                <circle
                  r={r}
                  fill={info.color}
                  stroke={isSel ? "#fff" : "#0b1428"}
                  strokeWidth={(isSel ? 2.2 : 1) / Math.sqrt(k)}
                />
                {t.tier === "GS" && <circle r={r * 0.4} fill="#0b1428" opacity={0.55} />}
                {k >= 3 && (
                  <text y={-r - 3 / Math.sqrt(k)} fontSize={10 / Math.sqrt(k)} className="marker-label">
                    {t.city}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      <ul className="legend">
        {TIERS.filter((x) => tournaments.some((t) => t.tier === x.id)).map((x) => (
          <li key={x.id}>
            <span className="dot" style={{ background: x.color }} />
            {x.label(tour)}
          </li>
        ))}
        <li>
          <span className="dot live-dot" /> Live now
        </li>
        <li>
          <span className="dot done-dot" /> Completed
        </li>
      </ul>

      {hover && (
        <div className="tooltip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <div className="tt-tier" style={{ color: tierInfo(hover.t.tier).color }}>
            {tierInfo(hover.t.tier).label(tour)} · {hover.t.surface}
            {hover.t.indoor ? " (indoor)" : ""}
          </div>
          <div className="tt-name">{hover.t.name}</div>
          <div className="tt-sub">
            {hover.t.city}, {hover.t.country} · {fmtRange(hover.t)}
          </div>
          {hover.t.status === "completed" && hover.t.champion && (
            <div className="tt-champ">🏆 {hover.t.champion.name}</div>
          )}
          {hover.t.status === "live" && <div className="tt-live">● In progress, click for the draw</div>}
        </div>
      )}
    </div>
  );
}

// Draw small tournaments first so big ones sit on top.
function order(t: Tournament & { status: Status }) {
  const tier = { "250": 0, "500": 1, "1000": 2, FINALS: 3, GS: 4 }[t.tier];
  return tier + (t.status === "live" ? 10 : 0);
}
