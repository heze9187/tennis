import type { Tier } from "../lib/types";

/**
 * Tournament tier is shown by shape; colour is left free for the champion.
 * Shapes are scaled to roughly equal area so none reads as "bigger".
 */
export const TIER_SHAPE: Record<Tier, "star" | "diamond" | "square" | "triangle" | "circle"> = {
  GS: "star",
  FINALS: "diamond",
  "1000": "square",
  "500": "triangle",
  "250": "circle",
};

/** SVG path for a tier's shape, centred on 0,0, sized like a circle of radius r. */
export function shapePath(tier: Tier, r: number): string {
  const f = (n: number) => n.toFixed(2);
  switch (TIER_SHAPE[tier]) {
    case "circle":
      return `M${f(-r)},0a${f(r)},${f(r)} 0 1,0 ${f(2 * r)},0a${f(r)},${f(r)} 0 1,0 ${f(-2 * r)},0Z`;
    case "square": {
      const h = r * 0.9;
      return `M${f(-h)},${f(-h)}H${f(h)}V${f(h)}H${f(-h)}Z`;
    }
    case "diamond": {
      const d = r * 1.25;
      return `M0,${f(-d)}L${f(d)},0L0,${f(d)}L${f(-d)},0Z`;
    }
    case "triangle": {
      const R = r * 1.42;
      const x = R * Math.sin(Math.PI / 3);
      // Nudged down so the shape sits optically centred.
      const dy = r * 0.12;
      return `M0,${f(-R + dy)}L${f(x)},${f(R / 2 + dy)}L${f(-x)},${f(R / 2 + dy)}Z`;
    }
    case "star": {
      const outer = r * 1.5;
      const inner = outer * 0.47;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const rad = i % 2 ? inner : outer;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        return `${f(Math.cos(a) * rad)},${f(Math.sin(a) * rad + r * 0.08)}`;
      });
      return `M${pts.join("L")}Z`;
    }
  }
}

/** Small inline marker for lists and the legend. `color` null draws it hollow. */
export function Marker({ tier, color, size = 12 }: { tier: Tier; color: string | null; size?: number }) {
  const r = size / 2 - 2;
  return (
    <svg className="marker" width={size} height={size} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} aria-hidden>
      <path
        d={shapePath(tier, r)}
        fill={color ?? "var(--pin-ring)"}
        stroke={color ? "rgba(0,0,0,0.12)" : "var(--label-3)"}
        strokeWidth={color ? 0.5 : 1.3}
        strokeLinejoin="round"
      />
    </svg>
  );
}
