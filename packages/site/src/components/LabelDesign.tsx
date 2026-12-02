import * as React from "react";
import { qrPath } from "./Qr";
import { strokeOf, symbolById, viewBoxOf } from "../lib/symbols";

/**
 * A designed label (ADR-0036 in maker-5-shared), drawn as SVG at 1:1 in mm:
 * a frame and its elements, all numbers, short texts and symbol ids. The same
 * drawing is the editor's canvas, a folder's thumbnail and the printed label.
 */

export type El =
  | { t: "text"; x: number; y: number; text: string; size: number; bold?: boolean; align?: "start" | "middle" | "end"; rot?: number }
  | { t: "symbol"; x: number; y: number; id: string; size: number; rot?: number }
  | { t: "qr"; x: number; y: number; size: number; data: string }
  | { t: "line"; x: number; y: number; x2: number; y2: number; w: number }
  | { t: "rect"; x: number; y: number; w: number; h: number; r?: number; line: number };

export interface Design { id?: string; folderId: string; name: string; w: number; h: number; r: number; els: El[]; at?: string }

/** The box an element takes, in mm: for selecting and dragging. */
export function boxOf(e: El): { x: number; y: number; w: number; h: number } {
  switch (e.t) {
    case "text": {
      const w = Math.max(1, e.text.length * e.size * 0.55);
      const x = e.align === "middle" ? e.x - w / 2 : e.align === "end" ? e.x - w : e.x;
      return { x, y: e.y - e.size * 0.8, w, h: e.size };
    }
    case "symbol": {
      const vb = viewBoxOf(e.id) ?? [0, 0, 24, 24];
      const k = e.size / Math.max(vb[2], vb[3]);
      return { x: e.x, y: e.y, w: vb[2] * k, h: vb[3] * k };
    }
    case "qr": return { x: e.x, y: e.y, w: e.size, h: e.size };
    case "line": return { x: Math.min(e.x, e.x2), y: Math.min(e.y, e.y2), w: Math.abs(e.x2 - e.x) || 0.5, h: Math.abs(e.y2 - e.y) || 0.5 };
    case "rect": return { x: e.x, y: e.y, w: e.w, h: e.h };
  }
}

function rotate(e: { rot?: number }, b: { x: number; y: number; w: number; h: number }) {
  return e.rot ? `rotate(${e.rot} ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined;
}

export function Element({ e }: { e: El }) {
  switch (e.t) {
    case "text":
      return (
        <text x={e.x} y={e.y} fontSize={e.size} fontWeight={e.bold ? 700 : 400} textAnchor={e.align ?? "start"}
          fontFamily="Inter, Arial, sans-serif" fill="#000" transform={rotate(e, boxOf(e))}>{e.text}</text>
      );
    case "symbol": {
      const hit = symbolById(e.id);
      const vb = viewBoxOf(e.id);
      const b = boxOf(e);
      if (!hit || !vb) return <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#c00" strokeDasharray="1 1" strokeWidth={0.2} />;
      return (
        <g transform={rotate(e, b)}>
          <svg x={b.x} y={b.y} width={b.w} height={b.h} viewBox={vb.join(" ")} overflow="visible">
            <path d={hit.s.d} fill="none" stroke="#000" strokeWidth={hit.c.unit === "icon" ? 2 : strokeOf(e.id, e.size)}
              strokeLinecap="round" strokeLinejoin="round" />
            {hit.s.texts?.map((x, i) => (
              <text key={i} x={x.x} y={x.y} fontSize={x.s} textAnchor={x.a ?? "start"} fontFamily="Arial, sans-serif" fill="#000">{x.v}</text>
            ))}
          </svg>
        </g>
      );
    }
    case "qr": {
      const q = qrPath(e.data, "M", 2);
      return (
        <svg x={e.x} y={e.y} width={e.size} height={e.size} viewBox={`0 0 ${q.n} ${q.n}`} shapeRendering="crispEdges">
          <rect width={q.n} height={q.n} fill="#fff" />
          <path d={q.d} fill="#000" />
        </svg>
      );
    }
    case "line":
      return <line x1={e.x} y1={e.y} x2={e.x2} y2={e.y2} stroke="#000" strokeWidth={e.w} strokeLinecap="round" />;
    case "rect":
      return <rect x={e.x} y={e.y} width={e.w} height={e.h} rx={e.r ?? 0} fill="none" stroke="#000" strokeWidth={e.line} />;
  }
}

/**
 * The label alone, at its size in mm (`scale` 1), or larger on screen. The
 * frame's outline is a cut guide, drawn only when asked.
 */
export function DesignSvg({ d, scale = 1, outline = false, className, style, children }: {
  d: Pick<Design, "w" | "h" | "r" | "els">; scale?: number; outline?: boolean; className?: string; style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  return (
    <svg className={className} style={style} width={`${d.w * scale}mm`} height={`${d.h * scale}mm`}
      viewBox={`0 0 ${d.w} ${d.h}`} xmlns="http://www.w3.org/2000/svg" role="img">
      <rect x={0} y={0} width={d.w} height={d.h} rx={d.r} fill="#fff" stroke={outline ? "#999" : "none"} strokeWidth={0.2} />
      {d.els.map((e, i) => <Element key={i} e={e} />)}
      {children}
    </svg>
  );
}
