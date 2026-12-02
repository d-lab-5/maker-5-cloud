/**
 * What each connector looks like (ADR-0029 in maker-5-shared): its face, the
 * outline and the layout of its contacts, in millimetres, as you look into
 * it. Schematic but to scale: the page draws a scale bar with each, so a
 * 5.5 × 2.1 barrel and a 5.5 × 2.5 one can be told apart by their numbers,
 * and a Micro-HDMI is seen to be a quarter of an HDMI.
 *
 * Jacks and banana plugs are drawn from the side, where the rings tell them
 * apart. The connectors' names and words are the ontology's (m5:Connectors);
 * only the geometry is here. A test checks that every connector has a face.
 */

/** body: the housing; hole: an opening; metal: a contact or a shell; ins: an insulator or tongue. */
export type Fill = "body" | "hole" | "metal" | "ins";
export type Part =
  | { t: "r"; x: number; y: number; w: number; h: number; r?: number; f: Fill; col?: string }
  | { t: "c"; x: number; y: number; d: number; f: Fill; col?: string }
  | { t: "p"; pts: [number, number][]; f: Fill; col?: string };
/** pins: where a contact's number or name is written on the large drawing (details), in mm. */
export interface Face { parts: Part[]; size: string; view?: "side"; pins?: Array<[number, number, string]> }

// ---- building blocks (centre origin, y down) --------------------------------
const r = (w: number, h: number, f: Fill, o: { x?: number; y?: number; r?: number; col?: string } = {}): Part =>
  ({ t: "r", x: o.x ?? 0, y: o.y ?? 0, w, h, f, ...(o.r ? { r: o.r } : {}), ...(o.col ? { col: o.col } : {}) });
const c = (d: number, f: Fill, x = 0, y = 0, col?: string): Part => ({ t: "c", x, y, d, f, ...(col ? { col } : {}) });
const p = (pts: [number, number][], f: Fill, col?: string): Part => ({ t: "p", pts, f, ...(col ? { col } : {}) });
/** A rectangle w × h with its corners cut by k: which corners ("tl tr br bl"). */
function cut(w: number, h: number, k: number, corners: string, f: Fill, col?: string, dx = 0, dy = 0): Part {
  const L = -w / 2 + dx, R = w / 2 + dx, T = -h / 2 + dy, B = h / 2 + dy;
  const has = (s: string) => corners.split(" ").includes(s);
  const pts: [number, number][] = [];
  if (has("tl")) pts.push([L, T + k], [L + k, T]); else pts.push([L, T]);
  if (has("tr")) pts.push([R - k, T], [R, T + k]); else pts.push([R, T]);
  if (has("br")) pts.push([R, B - k], [R - k, B]); else pts.push([R, B]);
  if (has("bl")) pts.push([L + k, B], [L, B - k]); else pts.push([L, B]);
  return p(pts, f, col);
}
/** A trapezoid: wt wide on top, wb at the bottom. */
const trap = (wt: number, wb: number, h: number, f: Fill, col?: string, dy = 0): Part =>
  p([[-wt / 2, -h / 2 + dy], [wt / 2, -h / 2 + dy], [wb / 2, h / 2 + dy], [-wb / 2, h / 2 + dy]], f, col);
/** n contacts in a row, centred, as small bars or dots. */
function row(n: number, pitch: number, y: number, w: number, h: number, f: Fill = "metal", round = false, dx = 0): Part[] {
  return Array.from({ length: n }, (_, i) => {
    const x = (i - (n - 1) / 2) * pitch + dx;
    return round ? c(w, f, x, y) : r(w, h, f, { x, y });
  });
}
/** A grid of square pins in a housing: rows × cols at pitch. */
function grid(rows: number, cols: number, pitch: number, d: number, f: Fill = "metal", round = false): Part[] {
  return Array.from({ length: rows }, (_, j) => row(cols, pitch, (j - (rows - 1) / 2) * pitch, d, d, f, round)).flat();
}
/** n points on a circle of radius rad, from angle a0 over span (degrees). */
const arc = (n: number, rad: number, a0: number, span: number, d: number, f: Fill = "metal"): Part[] =>
  Array.from({ length: n }, (_, i) => {
    const a = ((a0 + (n === 1 ? 0 : (span * i) / (n - 1))) * Math.PI) / 180;
    return c(d, f, rad * Math.cos(a), rad * Math.sin(a));
  });
/** A barrel plug from the front: the sleeve, the bore, maybe a pin in it. */
const barrel = (od: number, id: number, pin = 0): Face => ({
  parts: [c(od, "metal"), c(od - 0.6, "ins"), c(id + 0.5, "metal"), c(id, "hole"), ...(pin ? [c(pin, "metal")] : [])],
  size: `${od} × ${id} mm`,
});
/** A jack plug from the side: sleeve, then rings, then the tip; d thick, `len` long. */
function jack(d: number, len: number, rings: number): Face {
  const parts: Part[] = [r(len * 0.35, d * 2.2, "body", { x: -len * 0.62, r: 1 })];
  const seg = len / (rings + 2.2);
  let x = -len / 2;
  parts.push(r(seg * 1.2, d, "metal", { x: x + seg * 0.6 })); x += seg * 1.2;
  for (let i = 0; i < rings; i++) {
    parts.push(r(seg * 0.18, d, "hole", { x: x + seg * 0.09 })); x += seg * 0.18;
    parts.push(r(seg * 0.82, d, "metal", { x: x + seg * 0.41 })); x += seg * 0.82;
  }
  parts.push(r(seg * 0.18, d, "hole", { x: x + seg * 0.09 })); x += seg * 0.18;
  parts.push(p([[x, -d / 2], [x + seg * 0.55, -d / 2], [x + seg * 0.82, -d * 0.18], [x + seg * 0.82, d * 0.18], [x + seg * 0.55, d / 2], [x, d / 2]], "metal"));
  return { parts, size: `${d} mm, ${rings + 2} contacts`, view: "side" };
}
/** A plastic housing with a row (or rows) of contacts at a pitch: the board connectors. */
function housing(w: number, h: number, n: number, pitch: number, col: string, rows = 1, pin = 0.64): Part[] {
  return [r(w, h, "body", { col, r: 0.3 }), ...Array.from({ length: rows }, (_, j) =>
    row(n, pitch, (j - (rows - 1) / 2) * pitch, pin * 1.6, pin * 1.6, "hole")).flat(),
    ...Array.from({ length: rows }, (_, j) => row(n, pitch, (j - (rows - 1) / 2) * pitch, pin, pin, "metal")).flat()];
}
/** The ISO 7816 contact pad of a smart card or a SIM: C1–C4 down the left, C5–C8 down the right. */
const GOLDPAD = "#d4a84b";
function pad(x0: number, y0: number, w: number, h: number, pitch: number, colGap: number, labelOut = 0): { parts: Part[]; pins: Array<[number, number, string]> } {
  const parts: Part[] = [r(w, h, "metal", { x: x0, y: y0, col: GOLDPAD, r: 1 })];
  const pins: Array<[number, number, string]> = [];
  for (let k = 0; k < 8; k++) {
    const x = x0 + (k < 4 ? -colGap / 2 : colGap / 2), y = y0 + ((k % 4) - 1.5) * pitch;
    parts.push(r(colGap * 0.62, pitch * 0.72, "metal", { x, y, col: "#e3c06a", r: 0.25 }));
    // on a large card the names go beside the pad, where there is room
    pins.push([labelOut ? x0 + (k < 4 ? -labelOut : labelOut) : x, y, `C${k + 1}`]);
  }
  return { parts, pins };
}
const smart = pad(-26.9, -2.7, 11.4, 12.6, 2.54, 7.62, 9);
const mini = pad(0.6, 0, 11.4, 10.6, 2.54, 7.62);
const micro = pad(0, 0, 11, 10.4, 2.54, 7.62);
const nano = pad(0, 0, 10.6, 8.2, 2, 7.2);
const sdPin = (k: number): [number, number, string] => [(3.5 - (k - 1)) * 2.5 - 1.2, -13.3, String(k)];
/** An Edison screw base from below: the thread, the black insulator, the foot contact. */
const screwBase = (d: number): Face => ({ size: `Ø ${d} mm thread`, pins: [[0, 0, "L"]],
  parts: [c(d, "metal", 0, 0, "#b9bcc0"), c(d * 0.82, "ins", 0, 0, BLACK), c(d * 0.3, "metal", 0, 0, "#d0a24a")] });
/** A bayonet base from below: the sleeve with its two side pins, two foot contacts. */
const bayonet = (d: number, pin: number): Face => ({ size: `Ø ${d} mm`,
  parts: [r(d + pin * 1.4, pin * 0.55, "metal", { col: "#b9bcc0" }), c(d, "metal", 0, 0, "#b9bcc0"), c(d * 0.8, "ins", 0, 0, BLACK), c(d * 0.22, "metal", -d * 0.2, 0, "#d0a24a"), c(d * 0.22, "metal", d * 0.2, 0, "#d0a24a")] });
/** A mains screw terminal seen from above: a screw per pole, the wire entry below it. */
function screwBlock(poles: string[]): Face {
  const n = poles.length, pitch = 7.5, xs = poles.map((_, i) => (i - (n - 1) / 2) * pitch);
  return {
    size: `${n} × ${pitch} mm pitch`, pins: xs.map((x, i) => [x, -5.5, poles[i]] as [number, number, string]),
    parts: [r(n * pitch + 2, 13, "body", { col: "#e6e4de", r: 0.6 }), ...xs.flatMap((x) => [c(4.6, "metal", x, -0.8), r(3.6, 0.7, "hole", { x, y: -0.8 }), r(3.4, 2.4, "hole", { x, y: 4.2 })])],
  };
}
const mainsPins = (earth: Array<[number, number]>): Array<[number, number, string]> =>
  [[-9.5, 0, "L/N"], [9.5, 0, "N/L"], ...earth.map(([x, y]) => [x, y, "PE"] as [number, number, string])];

const YELLOW = "#e6b800", RED = "#c62828", BLACK = "#222", WHITE = "#f2f2ee", BLUE = "#1e5bb8", GREEN = "#2e7d32", ORANGE = "#ef6c00";
const BROWN = "#6d4c41";

/** A round cell end-on: its sleeve, the shoulder and the + cap; length in mm for the size line. */
const cell = (d: number, cap: number, len: string, col: string): Face => ({
  size: `Ø ${d} mm, ${len} mm long`, pins: [[0, 0, "+"]],
  parts: [c(d, "body", 0, 0, col), c(d - 1.2, "metal"), c(d - 2.4, "body", 0, 0, col), c(cap, "metal")],
});
/** A coin or button cell from its + side, the whole face metal. */
const coin = (d: number, thick: string): Face => ({
  size: `Ø ${d} mm, ${thick} mm thick`, pins: [[0, 0, "+"]], parts: [c(d, "metal"), c(d - 1.5, "metal")],
});
const hexagon = (across: number, x: number, y: number): [number, number][] =>
  Array.from({ length: 6 }, (_, k) => [x + (across / 2) * Math.cos((Math.PI / 3) * k), y + (across / 2) * Math.sin((Math.PI / 3) * k)] as [number, number]);

export const FACES: Record<string, Face> = {
  // ---- USB ----
  "usb-a": { size: "12 × 4.5 mm", parts: [r(12, 4.5, "metal", { r: 0.3 }), r(11.2, 3.8, "hole"), r(10.4, 1.8, "ins", { y: -0.85 }), ...row(4, 2.5, 0.25, 1.1, 0.4)] },
  "usb-b": { size: "8.5 × 7.8 mm", parts: [cut(8.5, 7.8, 1.6, "tl tr", "metal"), cut(7.7, 7, 1.3, "tl tr", "hole"), r(5, 3.4, "ins", { y: 0.3 }), ...row(2, 2.5, -1.6, 1, 0.4), ...row(2, 2.5, 2.2, 1, 0.4)] },
  "usb-b-3": { size: "12 × 11 mm", parts: [p([[-6, 5.5], [6, 5.5], [6, -1], [4.5, -2.4], [3.3, -2.4], [3.3, -5.5], [-3.3, -5.5], [-3.3, -2.4], [-4.5, -2.4], [-6, -1]], "metal"), r(5, 3.4, "ins", { y: 2 }), r(4.2, 1.6, "ins", { y: -3.8 }), ...row(2, 2.5, 0.1, 1, 0.4), ...row(2, 2.5, 3.9, 1, 0.4), ...row(5, 0.75, -3.8, 0.4, 0.8)] },
  "usb-c": { size: "8.4 × 2.6 mm", parts: [r(8.4, 2.6, "metal", { r: 1.3 }), r(7.8, 2.1, "hole", { r: 1.05 }), r(6.6, 0.7, "ins", { r: 0.3 }), ...row(12, 0.5, -0.18, 0.25, 0.3), ...row(12, 0.5, 0.18, 0.25, 0.3)] },
  "usb-mini-b": { size: "6.8 × 3 mm", parts: [cut(6.8, 3, 1, "bl br", "metal"), cut(6.2, 2.4, 0.8, "bl br", "hole"), r(4, 1, "ins", { y: -0.4 }), ...row(5, 0.8, 0.05, 0.4, 0.25)] },
  "usb-micro-b": { size: "6.9 × 1.8 mm", parts: [cut(6.9, 1.8, 0.7, "bl br", "metal"), cut(6.4, 1.3, 0.5, "bl br", "hole"), r(4.2, 0.6, "ins", { y: -0.3 }), ...row(5, 0.65, 0.05, 0.35, 0.2)] },
  "usb-micro-b-3": { size: "12.2 × 1.8 mm", parts: [cut(12.2, 1.8, 0.6, "bl br", "metal"), r(11.6, 1.3, "hole"), r(4.2, 0.6, "ins", { y: -0.3, x: -3.2 }), r(3.2, 0.6, "ins", { y: -0.3, x: 3.3 }), ...row(5, 0.65, 0.05, 0.35, 0.2, "metal", false, -3.2), ...row(5, 0.5, 0.05, 0.3, 0.2, "metal", false, 3.3)] },
  lightning: { size: "7.7 × 1.5 mm", parts: [r(7.7, 1.5, "metal", { r: 0.75 }), r(6.7, 0.6, "ins", { r: 0.3 }), ...row(8, 0.65, 0, 0.35, 0.45)] },
  // ---- video ----
  hdmi: { size: "14 × 4.5 mm", parts: [cut(14, 4.5, 1.3, "bl br", "metal"), cut(13.2, 3.7, 1.1, "bl br", "hole"), r(10.6, 1.5, "ins", { y: -0.5 }), ...row(10, 1, -0.95, 0.5, 0.5), ...row(9, 1, 0, 0.5, 0.5)] },
  "hdmi-mini": { size: "10.4 × 2.4 mm", parts: [cut(10.4, 2.4, 0.8, "bl br", "metal"), cut(9.8, 1.8, 0.6, "bl br", "hole"), r(8.2, 0.9, "ins", { y: -0.2 }), ...row(19, 0.4, -0.2, 0.22, 0.6)] },
  "hdmi-micro": { size: "5.8 × 2.2 mm", parts: [cut(5.8, 2.2, 0.5, "bl br", "metal"), cut(5.3, 1.7, 0.4, "bl br", "hole"), r(4.6, 0.6, "ins"), ...row(10, 0.4, -0.15, 0.2, 0.25), ...row(9, 0.4, 0.15, 0.2, 0.25)] },
  displayport: { size: "16 × 4.8 mm", parts: [cut(16, 4.8, 1.6, "br", "metal"), cut(15.2, 4, 1.3, "br", "hole"), r(12, 1.2, "ins", { y: -0.6 }), ...row(10, 1, -1.05, 0.5, 0.5), ...row(10, 1, -0.15, 0.5, 0.5, "metal", false, 0.5)] },
  "mini-displayport": { size: "7.5 × 4.6 mm", parts: [cut(7.5, 4.6, 1.2, "bl br", "metal"), cut(6.9, 4, 1, "bl br", "hole"), r(5.6, 1.1, "ins", { y: -0.4 }), ...row(10, 0.5, -0.8, 0.25, 0.4), ...row(10, 0.5, 0, 0.25, 0.4)] },
  "dvi-d": { size: "26 × 9 mm", parts: [trap(26, 22.5, 9, "body", WHITE), ...grid(3, 8, 1.9, 0.9, "hole").map((x) => ({ ...x, x: (x as { x: number }).x - 3 }) as Part), r(5, 1, "hole", { x: 9 })] },
  "dvi-i": { size: "26 × 9 mm", parts: [trap(26, 22.5, 9, "body", WHITE), ...grid(3, 8, 1.9, 0.9, "hole").map((x) => ({ ...x, x: (x as { x: number }).x - 3 }) as Part), r(5, 1, "hole", { x: 9 }), c(0.9, "hole", 7.8, -1.9), c(0.9, "hole", 10.2, -1.9), c(0.9, "hole", 7.8, 1.9), c(0.9, "hole", 10.2, 1.9)] },
  vga: { size: "17 × 8.3 mm", parts: [trap(16.9, 13.6, 8.3, "metal"), trap(15.3, 12.2, 6.6, "body", BLUE), ...row(5, 2.29, -1.98, 1, 1, "hole", true), ...row(5, 2.29, 0, 1, 1, "hole", true, -1.14), ...row(5, 2.29, 1.98, 1, 1, "hole", true)] },
  "s-video": { size: "Ø 9.5 mm", parts: [c(9.5, "metal"), c(8.2, "ins", 0, 0, BLACK), ...[[-1.7, 1.2], [1.7, 1.2], [-1.8, -1.2], [1.8, -1.2]].map(([x, y]) => c(0.9, "metal", x, y)), r(1.6, 1.4, "metal", { y: -2.8 })] },
  scart: { size: "48 × 15 mm", parts: [cut(48, 15, 4, "tr", "metal"), cut(45, 12, 3.4, "tr", "body", BLACK), ...row(11, 3.8, -2.5, 1.6, 2), ...row(10, 3.8, 2.5, 1.6, 2, "metal", false, -1.9)] },
  bnc: { size: "Ø 9.6 mm", parts: [c(9.6, "metal"), c(7.2, "hole"), c(6.4, "ins", 0, 0, WHITE), c(1.2, "metal"), r(1.2, 1.6, "metal", { x: -5.2 }), r(1.2, 1.6, "metal", { x: 5.2 })] },
  // ---- audio ----
  "jack-35-trs": jack(3.5, 14, 1),
  "jack-35-trrs": jack(3.5, 15, 2),
  "jack-25": jack(2.5, 11, 1),
  "jack-635": jack(6.35, 30, 1),
  rca: { size: "Ø 8 mm, pin 3.2 mm", parts: [c(8, "metal"), c(6.6, "hole"), c(5.4, "ins", 0, 0, RED), c(3.2, "metal")] },
  "rca-video": { size: "Ø 8 mm, pin 3.2 mm", parts: [c(8, "metal"), c(6.6, "hole"), c(5.4, "ins", 0, 0, YELLOW), c(3.2, "metal")] },
  "av-cvbs": { size: "3 × RCA, Ø 8 mm", parts: [YELLOW, WHITE, RED].flatMap((col, i) => [c(8, "metal", (i - 1) * 11), c(6.6, "hole", (i - 1) * 11), c(5.4, "ins", (i - 1) * 11, 0, col), c(3.2, "metal", (i - 1) * 11)]) },
  "xlr-3": { size: "Ø 19 mm", parts: [c(19, "metal"), c(16.5, "ins", 0, 0, BLACK), ...arc(3, 4.5, 30, 120, 2.2, "hole"), ...arc(3, 4.5, 30, 120, 1.6), r(3, 1.6, "metal", { y: -7.8 })] },
  toslink: { size: "7.6 × 6.5 mm", parts: [cut(7.6, 6.5, 1.6, "tl tr", "body", BLACK), c(2.6, "ins", 0, 0.3, WHITE), c(1, "hole", 0, 0.3, "#c62828")] },
  "mini-toslink": { size: "Ø 3.5 mm", parts: [c(6, "body", 0, 0, BLACK), c(3.5, "metal"), c(1.2, "ins", 0, 0, RED)] },
  "din-midi": { size: "Ø 15 mm", parts: [c(15, "metal"), c(13, "ins", 0, 0, BLACK), ...arc(5, 3.5, 180, 180, 1.2), r(2.2, 1.6, "metal", { y: 6.4 })] },
  speakon: { size: "Ø 24 mm", parts: [c(24, "body", 0, 0, BLACK), c(18, "hole"), c(10, "ins", 0, 0, BLACK), r(2.2, 1, "metal", { x: -6.8 }), r(2.2, 1, "metal", { x: 6.8 }), r(1, 2.2, "metal", { y: -6.8 }), r(1, 2.2, "metal", { y: 6.8 })] },
  banana: { size: "Ø 4 mm", view: "side", parts: [r(14, 9, "body", { x: -12, col: RED, r: 1.5 }), r(3, 4, "metal", { x: -3.5 }), p([[-2, -2], [3, -2.4], [8, -2], [13, -2], [14.5, 0], [13, 2], [8, 2], [3, 2.4], [-2, 2]], "metal")] },
  "speaker-clip": { size: "16 × 10 mm", parts: [r(16, 10, "body", { col: "#6d6d6d", r: 0.6 }), r(5.5, 7, "ins", { x: -4, col: RED, r: 0.6 }), r(5.5, 7, "ins", { x: 4, col: BLACK, r: 0.6 }), c(1.6, "hole", -4, 1.5), c(1.6, "hole", 4, 1.5)] },
  // ---- mains ----
  schuko: { size: "Ø 37 mm, pins 19 mm apart", pins: mainsPins([[0, -17.2], [0, 17.2]]), parts: [c(37, "body", 0, 0, BLACK), r(9, 2.4, "metal", { y: -17.2 }), r(9, 2.4, "metal", { y: 17.2 }), c(4.8, "metal", -9.5), c(4.8, "metal", 9.5)] },
  // the French plug: a hole for the socket's earth pin, no clips
  "french-e": { size: "Ø 36 mm, pins 19 mm apart", pins: mainsPins([[0, -10]]), parts: [c(36, "body", 0, 0, WHITE), c(4.8, "metal", -9.5), c(4.8, "metal", 9.5), c(5.6, "hole", 0, -10)] },
  // hybrid: both the clips and the hole
  "cee-7-7": { size: "Ø 37 mm, pins 19 mm apart", pins: mainsPins([[0, -17.2], [0, 17.2], [0, -10]]), parts: [c(37, "body", 0, 0, BLACK), r(9, 2.4, "metal", { y: -17.2 }), r(9, 2.4, "metal", { y: 17.2 }), c(4.8, "metal", -9.5), c(4.8, "metal", 9.5), c(5.6, "hole", 0, -10)] },
  "cee-7-17": { size: "Ø 35 mm, pins 19 mm apart", pins: mainsPins([]), parts: [c(35.3, "body", 0, 0, BLACK), c(4.8, "metal", -9.5), c(4.8, "metal", 9.5), c(5.6, "hole", 0, -10)] },
  euro: { size: "35 × 13.7 mm", parts: [p([[-17.5, 0], [-12, -6.85], [12, -6.85], [17.5, 0], [12, 6.85], [-12, 6.85]], "body", BLACK), c(4, "metal", -9.5), c(4, "metal", 9.5)] },
  "uk-bs1363": { size: "50 × 43 mm", parts: [r(50, 43, "body", { col: WHITE, r: 3 }), r(4, 8, "metal", { y: -11.5 }), r(6.35, 4, "metal", { x: -11.1, y: 10.7 }), r(6.35, 4, "metal", { x: 11.1, y: 10.7 })] },
  "us-nema-1-15": { size: "30 × 20 mm", parts: [r(30, 20, "body", { col: WHITE, r: 2 }), r(1.5, 6.35, "metal", { x: -6.35 }), r(1.5, 7.9, "metal", { x: 6.35 })] },
  "us-nema-5-15": { size: "30 × 26 mm", parts: [r(30, 26, "body", { col: WHITE, r: 2 }), r(1.5, 6.35, "metal", { x: -6.35, y: -3 }), r(1.5, 7.9, "metal", { x: 6.35, y: -3 }), c(4.8, "metal", 0, 7)] },
  "iec-c5": { size: "19 × 10 mm", parts: [c(8.6, "body", -5.2, 0.6, BLACK), c(8.6, "body", 5.2, 0.6, BLACK), c(8.6, "body", 0, -0.6, BLACK), c(2.2, "hole", -5.2, 1.4), c(2.2, "hole", 5.2, 1.4), c(2.2, "hole", 0, -2.2)] },
  "iec-c7": { size: "13.4 × 7.6 mm", parts: [c(7.6, "body", -2.9, 0, BLACK), c(7.6, "body", 2.9, 0, BLACK), r(5.8, 7.6, "body", { col: BLACK }), c(2.4, "hole", -2.9), c(2.4, "hole", 2.9)] },
  "iec-c13": { size: "24 × 15.5 mm", parts: [cut(24, 15.5, 4, "bl br", "body", BLACK), r(2.2, 6, "hole", { y: -3.5 }), r(2.2, 6, "hole", { x: -7, y: 3 }), r(2.2, 6, "hole", { x: 7, y: 3 })] },
  "iec-c15": { size: "24 × 15.5 mm", parts: [p([[-12, -7.75], [12, -7.75], [12, 3.75], [8, 7.75], [2.5, 7.75], [2.5, 5.2], [-2.5, 5.2], [-2.5, 7.75], [-8, 7.75], [-12, 3.75]], "body", BLACK), r(2.2, 6, "hole", { y: -3.5 }), r(2.2, 6, "hole", { x: -7, y: 3 }), r(2.2, 6, "hole", { x: 7, y: 3 })] },
  "ac-bare-2": { size: "Ø 6 mm cable", pins: [[-1.4, 0, "L"], [1.4, 0, "N"]], parts: [c(6.2, "body", 0, 0, WHITE), c(2.6, "ins", -1.4, 0, BROWN), c(2.6, "ins", 1.4, 0, BLUE), c(1.1, "metal", -1.4, 0, "#c7783a"), c(1.1, "metal", 1.4, 0, "#c7783a")] },
  "ac-bare-3": { size: "Ø 7 mm cable", pins: [[-1.5, -0.8, "L"], [1.5, -0.8, "N"], [0, 1.7, "PE"]], parts: [c(7, "body", 0, 0, WHITE), c(2.6, "ins", -1.5, -0.8, BROWN), c(2.6, "ins", 1.5, -0.8, BLUE), c(2.6, "ins", 0, 1.7, YELLOW), c(1.8, "ins", 0, 1.7, GREEN), c(1.1, "metal", -1.5, -0.8, "#c7783a"), c(1.1, "metal", 1.5, -0.8, "#c7783a"), c(1.1, "metal", 0, 1.7, "#c7783a")] },
  "ac-screw-2": screwBlock(["L", "N"]),
  "ac-screw-3": screwBlock(["L", "N", "PE"]),
  // ---- lamp bases: the base seen from below, the bulb's end ----
  e27: screwBase(26.5), e14: screwBase(13.9), e40: screwBase(39.5),
  b22d: bayonet(22, 4.6), b15d: bayonet(15, 3.6),
  gu10: { size: "pins 10 mm apart", pins: [[-5, 0, "L"], [5, 0, "N"]], parts: [c(50, "body", 0, 0, WHITE), c(22, "ins", 0, 0, WHITE), c(5, "metal", -5), c(5, "metal", 5), c(3, "metal", -5), c(3, "metal", 5)] },
  "gu5-3": { size: "pins 5.33 mm apart", parts: [c(50, "body", 0, 0, WHITE), c(14, "ins", 0, 0, WHITE), c(1.6, "metal", -2.67), c(1.6, "metal", 2.67)] },
  g9: { size: "loops 9 mm apart", parts: [r(14, 5, "ins", { col: WHITE, r: 1 }), r(2.2, 3.4, "metal", { x: -4.5 }), r(2.2, 3.4, "metal", { x: 4.5 })] },
  g4: { size: "pins 4 mm apart", parts: [r(9, 3.5, "ins", { col: WHITE, r: 0.8 }), c(0.9, "metal", -2), c(0.9, "metal", 2)] },
  "gy6-35": { size: "pins 6.35 mm apart", parts: [r(11, 4, "ins", { col: WHITE, r: 0.8 }), c(1.4, "metal", -3.18), c(1.4, "metal", 3.18)] },
  r7s: { size: "Ø 10 mm, 78 or 118 mm long", view: "side", parts: [r(78, 9, "ins", { col: WHITE, r: 3 }), r(8, 7, "metal", { x: -35 }), r(8, 7, "metal", { x: 35 }), r(3, 2.6, "metal", { x: -40 }), r(3, 2.6, "metal", { x: 40 })] },
  g13: { size: "Ø 26 mm tube, pins 12.7 mm apart", parts: [c(26, "metal"), c(22, "ins", 0, 0, WHITE), c(2.3, "metal", -6.35), c(2.3, "metal", 6.35)] },
  "iec-c19": { size: "31 × 21 mm", parts: [cut(31, 21, 4.5, "bl br", "body", BLACK), r(6.5, 2.2, "hole", { y: -5 }), r(6.5, 2.2, "hole", { x: -8, y: 3 }), r(6.5, 2.2, "hole", { x: 8, y: 3 })] },
  // ---- DC ----
  "barrel-55-21": barrel(5.5, 2.1),
  "barrel-55-25": barrel(5.5, 2.5),
  "barrel-35-135": barrel(3.5, 1.35),
  "barrel-40-17": barrel(4, 1.7),
  "barrel-25-07": barrel(2.5, 0.7),
  "barrel-45-30": barrel(4.5, 3, 0.6),
  "barrel-74-50": barrel(7.4, 5, 0.6),
  "lenovo-slim": { size: "11 × 4.5 mm", parts: [r(11, 4.5, "metal", { r: 0.5 }), r(9.8, 3.4, "hole", { r: 0.4 }), r(6.5, 1.2, "ins", { col: YELLOW, r: 0.3 })] },
  magsafe: { size: "17 × 4.5 mm", parts: [r(17, 4.5, "body", { col: WHITE, r: 2.25 }), r(13, 2.4, "metal", { r: 1.2 }), ...row(5, 2.2, 0, 1, 1, "ins", true)] },
  "magsafe-3": { size: "15 × 3 mm", parts: [r(15, 3, "body", { col: "#8a8f99", r: 1.5 }), r(11, 1.6, "metal", { r: 0.8 }), ...row(5, 1.9, 0, 0.8, 0.8, "ins", true)] },
  "car-socket": { size: "Ø 21 mm", parts: [c(21, "body", 0, 0, BLACK), c(5, "metal"), r(2, 4.5, "metal", { x: -10.2 }), r(2, 4.5, "metal", { x: 10.2 })] },
  xt30: { size: "10 × 5 mm", parts: [cut(10, 5, 1.6, "tl bl", "body", YELLOW), c(2, "hole", -2.5), c(2, "hole", 2.5), c(1.1, "metal", -2.5), c(1.1, "metal", 2.5)] },
  xt60: { size: "15.7 × 8.1 mm", parts: [cut(15.7, 8.1, 2.6, "tl bl", "body", YELLOW), c(4.4, "hole", -3.6), c(4.4, "hole", 3.6), c(3.5, "metal", -3.6), c(3.5, "metal", 3.6)] },
  xt90: { size: "21 × 10.8 mm", parts: [cut(21, 10.8, 3.4, "tl bl", "body", YELLOW), c(5.6, "hole", -4.9), c(5.6, "hole", 4.9), c(4.5, "metal", -4.9), c(4.5, "metal", 4.9)] },
  "deans-t": { size: "16 × 7 mm", parts: [r(16, 7, "body", { col: RED, r: 1 }), r(6, 1, "metal", { x: -3.5 }), r(1, 4.5, "metal", { x: 4 })] },
  anderson: { size: "2 × 8 mm", parts: [r(8, 8, "body", { x: -4, col: RED }), r(8, 8, "body", { x: 4, col: BLACK }), r(3.2, 1.4, "metal", { x: -4, y: 1.6 }), r(3.2, 1.4, "metal", { x: 4, y: 1.6 })] },
  "jst-rcy": { size: "5 × 3 mm", parts: [r(5, 3, "body", { col: RED, r: 0.4 }), ...row(2, 2.5, 0.2, 0.9, 0.9, "hole"), ...row(2, 2.5, 0.2, 0.5, 0.5)] },
  // ---- inside a PC ----
  "atx-24": { size: "52 × 10 mm, 2 × 12", parts: [r(52, 10, "body", { col: WHITE, r: 0.5 }), ...grid(2, 12, 4.2, 3.2, "hole"), ...grid(2, 12, 4.2, 1.6, "metal", true)] },
  "eps-8": { size: "18 × 10 mm, 2 × 4", parts: [r(18, 10, "body", { col: BLACK, r: 0.5 }), ...grid(2, 4, 4.2, 3.2, "hole"), ...grid(2, 4, 4.2, 1.6, "metal", true)] },
  "pcie-6": { size: "14 × 10 mm, 2 × 3", parts: [r(14, 10, "body", { col: BLACK, r: 0.5 }), ...grid(2, 3, 4.2, 3.2, "hole"), ...grid(2, 3, 4.2, 1.6, "metal", true)] },
  "pcie-8": { size: "18 × 10 mm, 2 × 4", parts: [r(18, 10, "body", { col: BLACK, r: 0.5 }), ...grid(2, 4, 4.2, 3.2, "hole"), ...grid(2, 4, 4.2, 1.6, "metal", true)] },
  "12vhpwr": { size: "19 × 9 mm, 2 × 6 + 4", parts: [r(19, 9, "body", { col: BLACK, r: 0.5 }), ...grid(2, 6, 3, 2.3, "hole").map((x) => ({ ...x, y: (x as { y: number }).y - 1.3 }) as Part), ...row(4, 2.2, 3.2, 1, 1, "metal", true)] },
  "molex-4": { size: "21 × 7 mm", parts: [cut(21, 7, 2, "tl tr", "body", WHITE), ...row(4, 5.08, 0.3, 2.6, 2.6, "hole", true), ...row(4, 5.08, 0.3, 1.6, 1.6, "metal", true)] },
  "sata-power": { size: "21 × 2 mm, 15", parts: [p([[-11, -1], [11, -1], [11, 1], [-9.5, 1], [-9.5, 2.5], [-11, 2.5]], "body", BLACK), ...row(15, 1.27, 0, 0.6, 1.2)] },
  "sata-data": { size: "8 × 2 mm, 7", parts: [p([[-4.5, -1], [4.5, -1], [4.5, 1], [-3, 1], [-3, 2.5], [-4.5, 2.5]], "body", BLACK), ...row(7, 1.27, 0, 0.6, 1.2)] },
  m2: { size: "22 mm wide", parts: [r(22, 6, "body", { col: GREEN, y: -1 }), ...row(30, 0.5, 1.4, 0.3, 2.2).filter((_, i) => i < 23 || i > 26)] },
  "fan-4": { size: "10 × 5 mm, 4", parts: [r(10, 5, "body", { col: WHITE, r: 0.3 }), r(10, 1, "body", { col: "#d6d6d0", y: -2 }), ...row(4, 2.54, 0.5, 1.1, 1.1, "hole"), ...row(4, 2.54, 0.5, 0.64, 0.64)] },
  // ---- network and radio ----
  rj45: { size: "11.7 × 8 mm, 8", parts: [r(11.7, 8, "body", { col: "#e8eef0", r: 0.4 }), r(5, 2.6, "body", { col: "#d0d8dc", y: -5.3 }), ...row(8, 1.02, 2.2, 0.5, 2.4)] },
  rj11: { size: "9.6 × 6.6 mm, 6", parts: [r(9.6, 6.6, "body", { col: "#e8eef0", r: 0.4 }), r(4, 2.2, "body", { col: "#d0d8dc", y: -4.4 }), ...row(6, 1.02, 1.6, 0.5, 2.2).map((x, i) => (i === 0 || i === 5 ? { ...x, f: "hole" as Fill } : x))] },
  tae: { size: "32 × 13 mm", parts: [p([[-16, -6.5], [16, -6.5], [16, 6.5], [-12, 6.5], [-12, 3.5], [-16, 3.5]], "body", WHITE), ...row(6, 4, 0, 1, 3)] },
  sfp: { size: "13.7 × 8.5 mm", parts: [r(13.7, 8.5, "metal", { r: 0.3 }), r(12, 6.5, "hole"), r(10, 1.2, "ins", { y: 1 })] },
  "fibre-lc": { size: "2 × 4.5 mm (duplex)", parts: [r(4.5, 4.5, "body", { x: -3.1, col: BLUE }), r(4.5, 4.5, "body", { x: 3.1, col: BLUE }), c(1.25, "ins", -3.1, 0, WHITE), c(1.25, "ins", 3.1, 0, WHITE), r(2, 1.4, "body", { x: -3.1, y: -2.9, col: BLUE }), r(2, 1.4, "body", { x: 3.1, y: -2.9, col: BLUE })] },
  "fibre-sc": { size: "9 × 7.4 mm", parts: [r(9, 7.4, "body", { col: GREEN, r: 0.5 }), r(5, 5, "body", { col: "#255d28" }), c(2.5, "ins", 0, 0, WHITE)] },
  "coax-f": { size: "Ø 11 mm", parts: [p(Array.from({ length: 6 }, (_, i) => [5.5 * Math.cos((i * Math.PI) / 3), 5.5 * Math.sin((i * Math.PI) / 3)] as [number, number]), "metal"), c(7.5, "hole"), c(6.5, "ins", 0, 0, WHITE), c(1, "metal")] },
  "coax-iec": { size: "Ø 9.5 mm", parts: [c(9.5, "metal"), c(8.3, "hole"), c(6.6, "ins", 0, 0, WHITE), c(2.4, "metal"), c(1.2, "hole")] },
  sma: { size: "Ø 6.35 mm", parts: [p(Array.from({ length: 6 }, (_, i) => [4 * Math.cos((i * Math.PI) / 3), 4 * Math.sin((i * Math.PI) / 3)] as [number, number]), "metal"), c(4.6, "hole"), c(4.1, "ins", 0, 0, WHITE), c(1.27, "metal")] },
  "rp-sma": { size: "Ø 6.35 mm", parts: [p(Array.from({ length: 6 }, (_, i) => [4 * Math.cos((i * Math.PI) / 3), 4 * Math.sin((i * Math.PI) / 3)] as [number, number]), "metal"), c(4.6, "hole"), c(4.1, "ins", 0, 0, WHITE), c(1.27, "metal"), c(0.6, "hole")] },
  ufl: { size: "Ø 2 mm", parts: [c(2.2, "metal"), c(1.6, "hole"), c(1.1, "ins", 0, 0, WHITE), c(0.4, "metal")] },
  // radio has no plug or socket: a typical module, to scale
  wifi: { size: "module 18 × 25.5 mm", parts: [r(18, 25.5, "body", { col: "#1f3b2c", r: 0.4 }), r(16, 17, "metal", { y: 3.5, r: 0.5 }),
    p([[-7, -11], [-7, -8], [-4, -8], [-4, -11], [-1, -11], [-1, -8], [2, -8], [2, -11], [5, -11], [5, -8]], "metal", "#d4a84b")] },
  bluetooth: { size: "module 15 × 27 mm", parts: [r(15, 27, "body", { col: "#1d4f8c", r: 0.4 }), r(13, 18, "body", { col: "#2b6cb3", y: -3 }),
    r(10, 6, "metal", { y: -2 }), ...row(6, 2.54, 12, 1, 1, "hole")] },
  zigbee: { size: "module 16 × 25 mm", parts: [r(16, 25, "body", { col: "#3c3c3c", r: 0.4 }), r(12, 12, "metal", { y: 4, r: 0.4 }),
    r(10, 4, "metal", { y: -8.5, col: "#d4a84b" })] },
  db9: { size: "17 × 8 mm, 5 + 4", parts: [trap(16.9, 13.4, 8, "metal"), trap(15, 12, 6.2, "body", BLACK), ...row(5, 2.77, -1.42, 1, 1, "hole", true), ...row(4, 2.77, 1.42, 1, 1, "hole", true)] },
  db25: { size: "38 × 8 mm, 13 + 12", parts: [trap(38.4, 34.8, 8, "metal"), trap(36.6, 33.4, 6.2, "body", BLACK), ...row(13, 2.77, -1.42, 1, 1, "hole", true), ...row(12, 2.77, 1.42, 1, 1, "hole", true)] },
  // ---- on a board ----
  "header-254": { size: "2.54 mm pitch", parts: housing(15.24, 2.54, 6, 2.54, BLACK) },
  idc: { size: "2 × 5, 2.54 mm", parts: [r(20, 9, "body", { col: BLACK, r: 0.4 }), r(14, 6, "hole"), r(4, 1.6, "body", { col: BLACK, y: 3.6 }), ...grid(2, 5, 2.54, 0.64)] },
  "jst-xh": { size: "2.5 mm pitch (3)", parts: [r(9.8, 5.75, "body", { col: WHITE, r: 0.3 }), r(8, 1, "body", { col: "#d6d6d0", y: -2.3 }), ...row(3, 2.5, 0.6, 1.4, 1.4, "hole"), ...row(3, 2.5, 0.6, 0.64, 0.64)] },
  "jst-ph": { size: "2.0 mm pitch (2)", parts: [r(6, 4.5, "body", { col: WHITE, r: 0.3 }), ...row(2, 2, 0.4, 1.2, 1.2, "hole"), ...row(2, 2, 0.4, 0.5, 0.5)] },
  "jst-sh": { size: "1.0 mm pitch (4)", parts: [r(6, 2.9, "body", { col: BLACK, r: 0.2 }), ...row(4, 1, 0.3, 0.6, 0.8, "hole"), ...row(4, 1, 0.3, 0.3, 0.5)] },
  grove: { size: "2.0 mm pitch (4)", parts: [r(10, 5, "body", { col: WHITE, r: 0.3 }), r(3, 1.2, "body", { col: "#d6d6d0", y: -3 }), ...row(4, 2, 0.4, 1.2, 1.2, "hole"), ...row(4, 2, 0.4, 0.5, 0.5)] },
  picoblade: { size: "1.25 mm pitch (4)", parts: [r(6.9, 3.2, "body", { col: WHITE, r: 0.2 }), ...row(4, 1.25, 0.3, 0.8, 1, "hole"), ...row(4, 1.25, 0.3, 0.4, 0.5)] },
  "screw-terminal": { size: "5.08 mm pitch (2)", parts: [r(10.2, 8.5, "body", { col: GREEN, r: 0.3 }), c(3.6, "metal", -2.54, -1.4), c(3.6, "metal", 2.54, -1.4), r(3, 0.6, "hole", { x: -2.54, y: -1.4 }), r(3, 0.6, "hole", { x: 2.54, y: -1.4 }), r(2.6, 2, "hole", { x: -2.54, y: 2.6 }), r(2.6, 2, "hole", { x: 2.54, y: 2.6 })] },
  "lever-terminal": { size: "18 × 8 mm (3)", parts: [r(18.5, 8, "body", { col: "#d9dde0", r: 0.5 }), ...row(3, 5.5, -1, 4.6, 4.2, "ins").map((x) => ({ ...x, col: ORANGE }) as Part), ...row(3, 5.5, 2.6, 2.6, 2.2, "hole", true)] },
  ffc: { size: "1.0 mm pitch (15)", parts: [r(16, 6, "body", { col: "#c98a2b" }), ...row(15, 1, 1.5, 0.6, 3)] },
  sd: { size: "24 × 32 mm, 9", pins: [...[1, 2, 3, 4, 5, 6, 7, 8].map(sdPin), [9, -11.5, "9"]], parts: [p([[-12, -16], [8.5, -16], [12, -12.5], [12, 16], [-12, 16]], "body", "#33424f"), ...row(8, 2.5, -13.3, 1.8, 4.2).map((x) => ({ ...x, x: (x as { x: number }).x - 1.2 }) as Part), r(1.8, 3.6, "metal", { x: 9, y: -11.5 })] },
  microsd: { size: "11 × 15 mm, 8", parts: [p([[-5.5, -7.5], [4, -7.5], [4, -4.5], [5.5, -3.5], [5.5, 7.5], [-5.5, 7.5]], "body", "#33424f"), ...row(8, 1.1, -5.5, 0.8, 3, "metal", false, -0.7)] },
  "memory-stick": { size: "21.5 × 50 mm, 10", parts: [cut(21.5, 50, 2.5, "bl", "body", "#2d3a8c"), r(19.6, 4.6, "hole", { y: -22.2 }), ...row(10, 1.9, -22.2, 1.2, 3.4)] },
  "ms-duo": { size: "20 × 31 mm, 10", parts: [cut(20, 31, 2, "bl", "body", "#2d3a8c"), r(18.4, 4, "hole", { y: -13.3 }), ...row(10, 1.75, -13.3, 1.1, 2.9)] },
  xd: { size: "20 × 25 mm, 18", parts: [cut(20, 25, 2, "tl tr", "body", "#e6e6e6"), r(18.6, 2.8, "body", { y: 10.8, col: "#bdbdbd" }), ...row(18, 1, 10.8, 0.62, 2.2)] },
  cf: { size: "36 × 43 mm, 50", parts: [r(36.4, 42.8, "body", { col: "#5a5a5a", r: 0.8 }), r(33, 4.4, "body", { y: -19.2, col: BLACK }),
    ...row(25, 1.27, -20.2, 0.62, 0.62, "hole", true), ...row(25, 1.27, -18.2, 0.62, 0.62, "hole", true)] },
  // the contacts as they sit on the card (ISO 7816-2), C1–C4 left, C5–C8 right
  "smart-card": { size: "85.6 × 54 mm, 8", pins: smart.pins, parts: [r(85.6, 53.98, "body", { col: "#3c78a8", r: 3.2 }), ...smart.parts] },
  sim: { size: "25 × 15 mm", pins: mini.pins, parts: [cut(25, 15, 3, "tr", "body", "#dfe5ea"), ...mini.parts] },
  "micro-sim": { size: "15 × 12 mm", pins: micro.pins, parts: [cut(15, 12, 2.5, "tr", "body", "#dfe5ea"), ...micro.parts] },
  "nano-sim": { size: "12.3 × 8.8 mm", pins: nano.pins, parts: [cut(12.3, 8.8, 1.6, "tr", "body", "#dfe5ea"), ...nano.parts] },
  // IKEA: drawn from the plug in hand, not from a published drawing; the sizes are approximate
  "ikea-led-24v": { size: "≈ 10 × 6 mm", parts: [r(10, 6, "body", { col: WHITE, r: 1.2 }), r(1.2, 2.6, "metal", { x: -2.2 }), r(1.2, 2.6, "metal", { x: 2.2 })] },
  "ikea-driver-cord": { size: "≈ 12 × 7 mm", parts: [r(12, 7, "body", { col: WHITE, r: 1.6 }), r(8, 3.6, "hole", { r: 0.8 }), c(1.4, "metal", -2.4), c(1.4, "metal", 2.4)] },
  // batteries (ADR-0029): a cell end-on, its + end towards you, to scale; a coin cell from its + side
  aa: cell(14.5, 5.5, "50.5", "#2f6fb3"),
  aaa: cell(10.5, 3.8, "44.5", "#2f6fb3"),
  c: cell(26.2, 7.5, "50", "#2f6fb3"),
  d: cell(34.2, 9.5, "61.5", "#2f6fb3"),
  "18650": cell(18, 8, "65", "#3a8f5a"),
  "21700": cell(21, 10, "70", "#3a8f5a"),
  "26650": cell(26, 12, "65", "#3a8f5a"),
  "14500": cell(14.2, 5.5, "50", "#c0392b"),
  "16340": cell(16, 7, "34", "#c0392b"),
  "9v": { size: "26.5 × 17.5 mm, 48.5 mm high", pins: [[-6.35, 0, "+"], [6.35, 0, "−"]],
    parts: [r(26.5, 17.5, "body", { col: "#2b2b2b", r: 1.5 }), c(6, "metal", -6.35, 0), p(hexagon(8.6, 6.35, 0), "metal")] },
  "4-5v": { size: "62 × 22 mm, 65 mm high", pins: [[-15, 0, "+"], [15, 0, "−"]],
    parts: [r(62, 22, "body", { col: "#d35400", r: 1.5 }), r(5, 1, "metal", { x: -15 }), r(9, 1, "metal", { x: 15 })] },
  cr2032: coin(20, "3.2"),
  cr2025: coin(20, "2.5"),
  cr2016: coin(20, "1.6"),
  cr2450: coin(24.5, "5"),
  cr1220: coin(12.5, "2"),
  lr44: coin(11.6, "5.4"),
  tamiya: { size: "≈ 15 × 9 mm", parts: [r(15, 9, "body", { col: WHITE, r: 1 }), r(4, 4, "hole", { x: -3.4 }), r(4, 4, "hole", { x: 3.4, r: 2 })] },
};

/** The drawing's box in mm, with a margin: [x, y, w, h]. */
export function bounds(face: Face, margin = 1): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const q of face.parts) {
    if (q.t === "r") { take(q.x - q.w / 2, q.y - q.h / 2); take(q.x + q.w / 2, q.y + q.h / 2); }
    else if (q.t === "c") { take(q.x - q.d / 2, q.y - q.d / 2); take(q.x + q.d / 2, q.y + q.d / 2); }
    else for (const [x, y] of q.pts) take(x, y);
  }
  return [x0 - margin, y0 - margin, x1 - x0 + 2 * margin, y1 - y0 + 2 * margin];
}

/** A scale bar that fits under the drawing: 1, 2, 5, 10 or 20 mm. */
export const scaleBar = (width: number) => [20, 10, 5, 2, 1].find((n) => n <= width * 0.8) ?? 1;
