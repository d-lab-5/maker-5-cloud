// Ports the NF C 15-100 / IEC 60617 installation symbols of DigitalHome.Cloud
// core (blockly/dxf/library: symbolsNfc15100.js and manifest.js, MIT) into
// nfc15100.json: each symbol's strokes as one SVG path in mm (y down), its
// texts, its box, names in en/de/fr and its references (ADR-0036 in maker-5-shared).
//
//   node packages/site/symbols/port-nfc15100.mjs <digitalhome-cloud-core>/blockly/dxf/library
//
// Re-run when that library changes; the result is committed, the source is not.
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const lib = process.argv[2];
if (!lib) { console.error("usage: port-nfc15100.mjs <library folder>"); process.exit(2); }
const manifest = (await import(pathToFileURL(join(lib, "manifest.js")).href)).default;
const { registerNfc15100Symbols } = await import(pathToFileURL(join(lib, "symbolsNfc15100.js")).href);

const n = (x) => Math.round(x * 100) / 100;
const blocks = new Map();
const dxf = {
  ensureLayer() {},
  addBlock(name, draw) {
    const d = [], texts = [], box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const track = (x, y) => { box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y); };
    const api = {
      line(x1, y1, x2, y2) { track(x1, -y1); track(x2, -y2); d.push(`M${n(x1)} ${n(-y1)}L${n(x2)} ${n(-y2)}`); },
      circle(cx, cy, r) { track(cx - r, -cy - r); track(cx + r, -cy + r);
        d.push(`M${n(cx - r)} ${n(-cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`); },
      arc(cx, cy, r, a0, a1) {
        track(cx - r, -cy - r); track(cx + r, -cy + r);
        const rad = (a) => (a * Math.PI) / 180;
        let sweep = a1 - a0; while (sweep < 0) sweep += 360;
        d.push(`M${n(cx + r * Math.cos(rad(a0)))} ${n(-(cy + r * Math.sin(rad(a0))))}A${n(r)} ${n(r)} 0 ${sweep > 180 ? 1 : 0} 1 ${n(cx + r * Math.cos(rad(a1)))} ${n(-(cy + r * Math.sin(rad(a1))))}`);
      },
      text(x, y, h, v, { align = "left" } = {}) {
        const s = String(v ?? ""); track(x, -y - h); track(x + s.length * h * 0.6, -y);
        texts.push({ x: n(x), y: n(-y), s: n(h), v: s, ...(align === "center" ? { a: "middle" } : {}) });
      },
      rect(x, y, w, h) { this.line(x, y, x + w, y); this.line(x + w, y, x + w, y + h); this.line(x + w, y + h, x, y + h); this.line(x, y + h, x, y); },
    };
    draw(api);
    blocks.set(name, { d: d.join(""), texts, box: [n(box.x0 - 0.5), n(box.y0 - 0.5), n(box.x1 - box.x0 + 1), n(box.y1 - box.y0 + 1)] });
  },
};
registerNfc15100Symbols(dxf);

const SUB = { protection: "protection", commandes: "controls", terminaux: "outlets", eclairage: "lighting",
  equipements: "appliances", comptage: "metering", terre: "earthing", divers: "other" };
const DE = {
  AGCP: "Hauptschalter AGCP 500 mA selektiv", DDR_30_AC: "FI-Schalter 30 mA Typ AC", DDR_30_A: "FI-Schalter 30 mA Typ A",
  DDR_30_F: "FI-Schalter 30 mA Typ F", DDR_30_B: "FI-Schalter 30 mA Typ B", DDR_300_AC: "FI-Schalter 300 mA Typ AC",
  DDR_300_A: "FI-Schalter 300 mA Typ A", MCB: "Leitungsschutzschalter", SPD: "Überspannungsschutz", CONTACTOR: "Schütz",
  TELERUPTEUR: "Stromstoßschalter", TRANSFO_TBT: "Kleinspannungstransformator", SOCKET_16A: "Steckdose 2P+E 16 A",
  SOCKET_20A: "Steckdose 2P+E 20 A", SOCKET_32A: "Steckdose 32 A", SOCKET_SPECIAL: "Gerätesteckdose (eigener Stromkreis)",
  SOCKET_RJ45: "Datendose RJ45", SOCKET_TV: "Antennendose TV/SAT", JUNCTION_BOX: "Abzweigdose", EARTH_BAR: "Erdungsschiene",
  LIGHT_CEILING: "Deckenleuchte", LIGHT_WALL: "Wandleuchte", LIGHT_RECESSED: "Einbauleuchte", LIGHT_SPOT: "Strahler",
  EMERGENCY_LIGHT: "Notleuchte (BAES)", SWITCH_SIMPLE: "Ausschalter", SWITCH_2WAY: "Wechselschalter", SWITCH_DOUBLE: "Serienschalter",
  DIMMER: "Dimmer", PUSH_BUTTON: "Taster", MOTION_SENSOR: "Bewegungsmelder", WATER_HEATER: "Warmwasserspeicher",
  VMC: "Kontrollierte Lüftung (VMC)", ROLLER_SHUTTER: "Rollladen", OVEN: "Backofen", HOB: "Kochfeld", WASHING_MACHINE: "Waschmaschine",
  DISHWASHER: "Geschirrspüler", MOTOR: "Motor", BELL: "Klingel", METER: "Stromzähler", COMM_PANEL: "Kommunikationsverteiler (ETEL)",
  EARTH_ROD: "Erder", EQUIPOTENTIAL: "Potentialausgleich", CIRCUIT_END: "Stromkreisende", BOX_HEATING: "Heizkörper / Wärmepumpe",
  BOX_IRVE: "Ladestation für E-Autos (IRVE)",
};
const out = [];
for (const b of manifest.blocks.filter((x) => x.kind === "symbol")) {
  const g = blocks.get(b.name);
  if (!g) throw new Error(`no drawing for ${b.name}`);
  if (!DE[b.name]) throw new Error(`no German name for ${b.name}`);
  out.push({ id: `nfc15100/${b.name.toLowerCase().replace(/_/g, "-")}`, sub: SUB[b.category] ?? "other",
    name: { en: b.label.en, de: DE[b.name], fr: b.label.fr },
    ...(b.iec60617 ? { iec60617: b.iec60617 } : {}), ...(b.nfc15100 ? { nfc15100: b.nfc15100 } : {}), ...g });
}
const target = fileURLToPath(new URL("./nfc15100.json", import.meta.url));
writeFileSync(target, JSON.stringify({ source: "DigitalHome.Cloud core, blockly/dxf/library (MIT)", symbols: out }, null, 1) + "\n");
console.log(`${out.length} symbols -> nfc15100.json`);
