import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { select } from "d3-selection";
import "d3-transition";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { feature, mesh } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import type { Status, Tour, Tournament } from "../lib/types";
import { tierInfo, fmtRange } from "../lib/season";

const REGIONS: { id: string; label: string; center: [number, number]; k: number }[] = [
  { id: "world", label: "World", center: [10, 18], k: 1 },
  { id: "europe", label: "Europe", center: [8, 47], k: 4.5 },
  { id: "americas", label: "Americas", center: [-82, 22], k: 2.3 },
  { id: "asia", label: "Asia-Pacific", center: [125, 2], k: 2.1 },
];

type Pt = Tournament & { status: Status };

interface Props {
  tour: Tour;
  tournaments: Pt[];
  selected: string | null;
  onSelect: (t: Tournament) => void;
  /** Space covered by floating UI, so the world is framed in what is left. */
  insets: { left: number; bottom: number; top: number };
}

export function WorldMap({ tour, tournaments, selected, onSelect, insets }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown>>(null);
  const [size, setSize] = useState({ w: 1200, h: 800 });
  const [tf, setTf] = useState({ x: 0, y: 0, k: 1 });
  const k = tf.k;
  const [hover, setHover] = useState<{ t: Pt; x: number; y: number } | null>(null);
  const [region, setRegion] = useState("world");

  useLayoutEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const projection = useMemo(() => {
    const pad = 24;
    const left = size.w > 760 ? insets.left : 0;
    // Frame the inhabited world (no Antarctica) so the land reads larger.
    const frame: GeoJSON.MultiPoint = {
      type: "MultiPoint",
      coordinates: [
        [-168, 72], [-180, 0], [180, 0], [190, 60], [0, -56], [-75, -56], [150, -47], [20, 78],
      ],
    };
    return geoNaturalEarth1().fitExtent(
      [
        [left + pad, insets.top + pad],
        [size.w - pad, size.h - insets.bottom - pad],
      ],
      frame,
    );
  }, [size, insets.left, insets.bottom, insets.top]);
  const path = useMemo(() => geoPath(projection), [projection]);

  const { land, borders } = useMemo(() => {
    const topo = world as any;
    return {
      land: {
        ...(feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection),
        features: (feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection).features.filter(
          (f) => f.properties?.name !== "Antarctica",
        ),
      } as GeoJSON.FeatureCollection,
      borders: mesh(topo, topo.objects.countries, (a: any, b: any) => a !== b),
    };
  }, []);

  useEffect(() => {
    const svg = select(svgRef.current!);
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 16])
      .on("zoom", (e) => {
        setTf({ x: e.transform.x, y: e.transform.y, k: e.transform.k });
        setHover(null);
        if (e.sourceEvent) setRegion("");
      });
    svg.call(z).on("dblclick.zoom", null);
    zoomRef.current = z;
  }, []);

  // Keep panning within the map when the window size changes.
  useEffect(() => {
    zoomRef.current?.translateExtent([
      [0, 0],
      [size.w, size.h],
    ]);
  }, [size]);

  const goTo = (id: string) => {
    const r = REGIONS.find((x) => x.id === id)!;
    setRegion(id);
    const [x, y] = projection(r.center)!;
    const cx = (size.w > 760 ? insets.left : 0) + (size.w - (size.w > 760 ? insets.left : 0)) / 2;
    const cy = insets.top + (size.h - insets.bottom - insets.top) / 2;
    const t =
      id === "world" ? zoomIdentity : zoomIdentity.translate(cx, cy).scale(r.k).translate(-x, -y);
    select(svgRef.current!)
      .transition()
      .duration(prefersReducedMotion() ? 0 : 900)
      .call(zoomRef.current!.transform as any, t);
  };

  // Geographic positions, before zoom.
  const base = useMemo(
    () =>
      [...tournaments]
        .sort((a, b) => order(a) - order(b))
        .map((t) => {
          const [x, y] = projection([t.lon, t.lat])!;
          return { t, x, y };
        }),
    [tournaments, projection],
  );

  // Pins live in screen space so they keep a constant size as you zoom,
  // like Maps. Tournaments sharing a city fan out around it.
  const grow = 1 + 0.14 * Math.log2(k);
  const pins = useMemo(() => {
    const seen = new Map<string, number>();
    return base.map(({ t, x, y }) => {
      const key = `${Math.round(t.lat * 2)}:${Math.round(t.lon * 2)}`;
      const n = seen.get(key) ?? 0;
      seen.set(key, n + 1);
      const spread = n === 0 ? 0 : (6 + n * 1.5) * grow;
      return {
        t,
        sx: tf.x + x * k + Math.cos(n * 2.4) * spread,
        sy: tf.y + y * k + Math.sin(n * 2.4) * spread,
      };
    });
  }, [base, tf, k, grow]);

  // Greedy label placement: the most important pins claim space first,
  // and any label that would collide is simply left out.
  const labels = useMemo(() => {
    const out = new Set<string>();
    const boxes: [number, number, number, number][] = [];
    const ranked = [...pins].sort((a, b) => priority(b.t, selected) - priority(a.t, selected));
    for (const { t, sx, sy } of ranked) {
      const isSel = t.eventId === selected;
      const live = t.status === "live";
      if (!isSel && !(live && k >= 1.6) && k < 2.6) continue;
      if (sx < 0 || sy < 0 || sx > size.w || sy > size.h) continue;
      const text = isSel || live ? t.name : t.city;
      const w = text.length * (isSel || live ? 6.8 : 6.2) + 6;
      const r = tierInfo(t.tier).r * grow;
      const box: [number, number, number, number] = [sx - w / 2, sy + r + 2, sx + w / 2, sy + r + 18];
      const hit = boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
      if (hit && !isSel) continue;
      boxes.push(box);
      out.add(t.eventId);
    }
    return out;
  }, [pins, selected, k, size, grow]);

  return (
    <div className="map-wrap" ref={wrapRef}>
      <svg
        ref={svgRef}
        width={size.w}
        height={size.h}
        className="map"
        role="img"
        aria-label="World map of tournaments"
      >
        <defs>
          <filter id="pin-shadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="1" stdDeviation="1.2" floodOpacity="0.28" />
          </filter>
        </defs>
        <g transform={`translate(${tf.x},${tf.y}) scale(${k})`}>
          <path d={path(land)!} className="land" />
          <path d={path(borders)!} className="borders" strokeWidth={0.6 / k} />
        </g>
        <g>
          {pins.map(({ t, sx, sy }) => {
            const info = tierInfo(t.tier);
            const live = t.status === "live";
            const r = info.r * (live ? 1.2 : 1) * grow;
            const isSel = selected === t.eventId;
            return (
              <g
                key={t.eventId}
                className={`pin ${t.status} ${isSel ? "selected" : ""}`}
                transform={`translate(${sx},${sy})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(t);
                }}
                onMouseEnter={(e) => setHover({ t, x: e.clientX, y: e.clientY })}
                onMouseMove={(e) => setHover({ t, x: e.clientX, y: e.clientY })}
                onMouseLeave={() => setHover(null)}
                tabIndex={0}
                role="button"
                aria-label={`${t.name}, ${t.city}${live ? ", live now" : ""}`}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(t)}
              >
                <circle r={Math.max(r + 6, 11)} fill="transparent" />
                {live && <circle r={r} className="pulse" strokeWidth={1.5} />}
                {isSel && <circle r={r + 5} className="halo" style={{ fill: info.color }} />}
                <circle r={r} fill={info.color} className="dot-core" strokeWidth={isSel ? 2.5 : 1.5} filter="url(#pin-shadow)" />
                {labels.has(t.eventId) && (
                  <text y={r + 13} fontSize={isSel || live ? 12 : 11} strokeWidth={3} className={`pin-label ${live ? "live" : ""} ${isSel ? "sel" : ""}`}>
                    {isSel || live ? t.name : t.city}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      <div
        className="map-controls glass"
        role="group"
        aria-label="Map region"
        style={{ bottom: insets.bottom + 16 }}
      >
        {REGIONS.map((r) => (
          <button key={r.id} className={region === r.id ? "on" : ""} onClick={() => goTo(r.id)}>
            {r.label}
          </button>
        ))}
      </div>

      {hover && (
        <div className="tooltip glass" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <div className="tt-eyebrow">
            <span className="tier-dot" style={{ background: tierInfo(hover.t.tier).color }} />
            {tierInfo(hover.t.tier).label(tour)}
          </div>
          <div className="tt-name">{hover.t.name}</div>
          <div className="tt-sub">
            {hover.t.city} · {fmtRange(hover.t)}
          </div>
          {hover.t.status === "completed" && hover.t.champion && (
            <div className="tt-foot">Won by {hover.t.champion.name}</div>
          )}
          {hover.t.status === "live" && <div className="tt-foot live">Live now</div>}
        </div>
      )}
    </div>
  );
}

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function priority(t: Pt, selected: string | null) {
  return (t.eventId === selected ? 100 : 0) + (t.status === "live" ? 50 : 0) + order(t) + (t.status === "upcoming" ? -1 : 0);
}

// Draw small tournaments first so big ones sit on top.
function order(t: Pt) {
  const tier = { "250": 0, "500": 1, "1000": 2, FINALS: 3, GS: 4 }[t.tier];
  return tier + (t.status === "live" ? 10 : 0);
}
