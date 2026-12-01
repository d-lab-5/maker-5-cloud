import * as React from "react";
import { FACES, bounds, scaleBar, type Fill, type Part } from "../lib/connectorFaces";

/**
 * A connector's face (ADR-0029), drawn in the edge's Fritzing breadboard
 * style: flat colours, an outline a shade darker, metal with a soft sheen,
 * small contacts gold. The geometry is ours (lib/connectorFaces.ts): the
 * Fritzing library itself is CC BY-SA and has no plug faces. Under it a
 * scale bar, so sizes compare across cards.
 */

const BASE: Record<Fill, string> = { body: "#4a4a4a", hole: "#1b1b1b", metal: "#c9ccd1", ins: "#ece9e0" };
const GOLD = "#d4a84b";

function shade(hex: string, k: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, "0")).join("")}`;
}

const area = (q: Part) => (q.t === "r" ? q.w * q.h : q.t === "c" ? (Math.PI * q.d * q.d) / 4 : 99);
/** Its colour: what the face says, else by kind; small contacts are gold, as Fritzing draws pins. */
const colourOf = (q: Part) => q.col ?? (q.f === "metal" && area(q) < 3 ? GOLD : BASE[q.f]);

export function ConnectorFace({ code, height = 72, scale = true, title, numbers = false }: {
  code: string; height?: number; scale?: boolean; title?: string;
  /** write the pins' numbers or names on it (the details view) */
  numbers?: boolean;
}) {
  const face = FACES[code];
  // the code in the id too: drawings rendered apart (SSR, a sheet) must not share gradients
  const uid = `cf-${code}-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (!face) return null;
  const [x, y, w, h] = bounds(face);
  const bar = scaleBar(w);
  const stroke = Math.max(w, h) / 160;
  const extra = scale ? Math.max(h, w * 0.55) * 0.26 + 1 : 0;
  const colours = [...new Set(face.parts.map(colourOf))];
  const grad = (c: string) => `${uid}g${colours.indexOf(c)}`;
  const shape = (q: Part, i: number) => {
    const c = colourOf(q);
    const fill = q.f === "hole" ? c : `url(#${grad(c)})`;
    // a hole gets a lighter rim, so it shows in a black housing too
    const common = { key: i, fill, stroke: q.f === "hole" ? "#6b6b6b" : shade(c, -0.4), strokeWidth: stroke };
    if (q.t === "r") return <rect {...common} x={q.x - q.w / 2} y={q.y - q.h / 2} width={q.w} height={q.h} rx={q.r ?? Math.min(q.w, q.h) * 0.06} />;
    if (q.t === "c") return <circle {...common} cx={q.x} cy={q.y} r={q.d / 2} />;
    return <polygon {...common} strokeLinejoin="round" points={q.pts.map(([px, py]) => `${px},${py}`).join(" ")} />;
  };
  return (
    <svg className="mk-face" role="img" aria-label={title ?? code} viewBox={`${x} ${y} ${w} ${h + extra}`}
      height={height} width={(height * w) / (h + extra)} style={{ maxWidth: "100%" }}>
      <defs>
        {colours.map((c) => (
          <linearGradient key={c} id={grad(c)} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={shade(c, 0.28)} />
            <stop offset="0.55" stopColor={c} />
            <stop offset="1" stopColor={shade(c, -0.18)} />
          </linearGradient>
        ))}
      </defs>
      {face.parts.map(shape)}
      {numbers && face.pins && (() => {
        // a size that fits between neighbouring contacts, read on a light outline
        const gap = Math.min(...face.pins.flatMap(([ax, ay], i) => face.pins!.slice(i + 1).map(([bx, by]) => Math.hypot(ax - bx, ay - by))));
        const fs = Math.max(Math.min(w, h) / 40, Math.min(Number.isFinite(gap) ? gap * 0.8 : 3, Math.max(w, h) / 9));
        return (
          <g className="mk-face__pins" fontSize={fs} textAnchor="middle" dominantBaseline="central">
            {face.pins.map(([px, py, label]) => (
              <text key={`${px},${py},${label}`} x={px} y={py} strokeWidth={fs * 0.22}>{label}</text>
            ))}
          </g>
        );
      })()}
      {scale && (
        <g className="mk-face__scale">
          <line x1={x + (w - bar) / 2} x2={x + (w + bar) / 2} y1={y + h + extra * 0.45} y2={y + h + extra * 0.45} strokeWidth={stroke * 1.4} />
          <line x1={x + (w - bar) / 2} x2={x + (w - bar) / 2} y1={y + h + extra * 0.25} y2={y + h + extra * 0.65} strokeWidth={stroke * 1.4} />
          <line x1={x + (w + bar) / 2} x2={x + (w + bar) / 2} y1={y + h + extra * 0.25} y2={y + h + extra * 0.65} strokeWidth={stroke * 1.4} />
          <text x={x + w / 2} y={y + h + extra * 0.98} fontSize={extra * 0.42} textAnchor="middle">{bar} mm</text>
        </g>
      )}
    </svg>
  );
}
