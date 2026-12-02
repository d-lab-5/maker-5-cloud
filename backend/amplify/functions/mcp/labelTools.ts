// claude.ai's label tools (ADR-0036 in maker-5-shared): read the person's
// label folders and labels, look up symbols, make a label in a folder, and
// put labels in their one print queue. A chat never changes or deletes what
// the person made and never prints: the labels function refuses it (its
// CHAT_OPS), whatever these tools do.

import type { Port } from "./tools";
import { SYMBOL_INDEX } from "./symbols.generated";

interface Tool {
  name: string; title: string; description: string; inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  run(args: Record<string, unknown>, port: Port): Promise<unknown>;
}
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const READ = { readOnlyHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const Q = "query L($op: String!, $args: AWSJSON) { labels(op: $op, args: $args) }";
const M = "mutation C($op: String!, $args: AWSJSON) { changeLabels(op: $op, args: $args) }";
const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);
const read = async <T,>(port: Port, op: string, args: Record<string, unknown> = {}) =>
  parse((await port.gql<{ labels: unknown }>(Q, { op, args: JSON.stringify(args) })).labels) as T;
const write = async <T,>(port: Port, op: string, args: Record<string, unknown>) =>
  parse((await port.gql<{ changeLabels: unknown }>(M, { op, args: JSON.stringify(args) })).changeLabels) as T;

const FOLDER = /^f-[23456789abcdefghjkmnpqrstuvwxyz]{10}$/;
const DESIGN = /^d-[23456789abcdefghjkmnpqrstuvwxyz]{10}$/;
const link = (port: Port) => `${port.site}labels/`;

const element = {
  type: "object",
  description:
    "One element, in mm from the label's top left. text: {t:\"text\", x, y (baseline), text, size (letter height), bold?, align? start|middle|end, rot? 0|90|180|270}. " +
    "symbol: {t:\"symbol\", x, y (top left), id (from label_symbols), size (its larger side), rot?}. qr: {t:\"qr\", x, y, size, data (a link or text)}. " +
    "line: {t:\"line\", x, y, x2, y2, w (thickness)}. rect: {t:\"rect\", x, y, w, h, r? (corner), line (thickness)}.",
};

export const LABEL_TOOLS: Tool[] = [
  {
    name: "label_folders",
    title: "Label folders",
    description:
      "The person's label folders, and the labels in one (folder given): each label's id, name and size in mm. " +
      "Their own labels, not an organisation's.",
    inputSchema: obj({ folder: { type: "string", description: "A folder, f-…, to list its labels." } }),
    annotations: READ,
    run: async (args, port) => {
      const folders = await read<Array<{ id: string; name: string }>>(port, "folders");
      const f = typeof args.folder === "string" ? args.folder : "";
      if (f && !FOLDER.test(f)) throw new Error("A folder is named by its id, f-…, as label_folders lists them.");
      const labels = f ? (await read<Array<{ id: string; name: string; w: number; h: number }>>(port, "designs", { folderId: f }))
        .map((d) => ({ id: d.id, name: d.name, w: d.w, h: d.h })) : undefined;
      return { folders: folders.map((x) => ({ id: x.id, name: x.name })), ...(labels ? { labels } : {}), link: link(port) };
    },
  },
  {
    name: "label_symbols",
    title: "Label symbols",
    description:
      "The symbols a label can show: NF C 15-100 / IEC 60617 installation symbols (sockets, switches, breakers, RCDs, lights, " +
      "appliances), each with a friendly icon twin (category friendly, the same names: friendly/<id> for nfc15100/<id>; " +
      "take the friendly one where people read the label at a glance, the technical one on a fuse board or a plan), " +
      "and scene icons (Christmas, Easter, Halloween, celebration, wellness and massage, cozy, home, kitchen, garden, " +
      "children, storage, workshop, water, ventilation, lighting scenes and lamps, switches, household appliances, network, " +
      "sport, travel, media, animals, health, safety, weather). " +
      "Search by words in en, de or fr, or list a category (nfc15100, friendly, scene) or a subcategory.",
    inputSchema: obj({
      query: { type: "string", maxLength: 60 },
      category: { type: "string", enum: SYMBOL_INDEX.map((c) => c.id) },
      sub: { type: "string", maxLength: 30 },
    }),
    annotations: READ,
    run: async (args) => {
      const words = String(args.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const out = [];
      for (const c of SYMBOL_INDEX) {
        if (args.category && c.id !== args.category) continue;
        for (const s of c.symbols) {
          if (args.sub && s.sub !== args.sub) continue;
          const hay = [s.id, ...Object.values(s.name), s.iec60617 ?? "", s.nfc15100 ?? ""].join(" ").toLowerCase();
          if (words.every((w) => hay.includes(w))) out.push({ id: s.id, name: s.name.en, sub: s.sub, ...(s.nfc15100 ? { nfc15100: s.nfc15100 } : {}), ...(s.twin ? { twin: s.twin } : {}) });
        }
      }
      if (!words.length && !args.category) return { categories: SYMBOL_INDEX.map((c) => ({ id: c.id, name: c.name.en, subs: c.subs.map((s) => s.id) })) };
      return { symbols: out.slice(0, 80), ...(out.length > 80 ? { more: out.length - 80 } : {}) };
    },
  },
  {
    name: "make_label",
    title: "Make a label",
    description:
      "Only after the person said yes to it. Makes a new label in one of their folders (folder, f-…), or in a new folder " +
      "(folderName): its size in mm and its elements. It never changes or deletes a label; the person changes it on the site. " +
      "Show the person what it will hold first; keep texts short and symbols from label_symbols.",
    inputSchema: obj({
      folder: { type: "string" }, folderName: { type: "string", maxLength: 80 },
      name: { type: "string", maxLength: 80 },
      w: { type: "number", minimum: 5, maximum: 200 }, h: { type: "number", minimum: 5, maximum: 287 },
      r: { type: "number", minimum: 0, maximum: 20 },
      elements: { type: "array", maxItems: 80, items: element },
      queue: { type: "integer", minimum: 0, maximum: 50, description: "Copies to put in the print queue at once; 0 or none for none." },
    }, ["name", "w", "h", "elements"]),
    annotations: WRITE,
    run: async (args, port) => {
      let folderId = typeof args.folder === "string" ? args.folder : "";
      if (folderId && !FOLDER.test(folderId)) throw new Error("A folder is named by its id, f-…, as label_folders lists them.");
      if (!folderId) {
        const name = String(args.folderName ?? "").trim();
        if (!name) throw new Error("Give folder (f-…) or folderName for a new one.");
        const have = (await read<Array<{ id: string; name: string }>>(port, "folders")).find((f) => f.name.toLowerCase() === name.toLowerCase());
        folderId = have?.id ?? (await write<{ id: string }>(port, "saveFolder", { name })).id;
      }
      const d = await write<{ id: string; name: string; w: number; h: number }>(port, "saveDesign", {
        design: { folderId, name: args.name, w: args.w, h: args.h, r: args.r ?? 0, els: args.elements ?? [] },
      });
      const copies = Number(args.queue ?? 0);
      if (copies > 0) await write(port, "enqueue", { items: [{ designId: d.id, copies }] });
      return { label: { id: d.id, name: d.name, w: d.w, h: d.h, folder: folderId }, queued: copies, link: link(port),
        next: "The person checks it, changes it if needed and prints it from Labels." };
    },
  },
  {
    name: "queue_labels",
    title: "Put labels in the print queue",
    description:
      "Only after the person said yes. Puts their labels (d-…, as label_folders lists them) in their one print queue, with how " +
      "many of each. It never prints: the person prints the queue on the site.",
    inputSchema: obj({
      labels: { type: "array", minItems: 1, maxItems: 100, items: obj({ id: { type: "string" }, copies: { type: "integer", minimum: 1, maximum: 50 } }, ["id"]) },
    }, ["labels"]),
    annotations: WRITE,
    run: async (args, port) => {
      const list = Array.isArray(args.labels) ? (args.labels as Array<{ id?: unknown; copies?: unknown }>) : [];
      for (const x of list) if (!DESIGN.test(String(x?.id ?? ""))) throw new Error("A label is named by its id, d-…, as label_folders lists them.");
      const got = await write<unknown[]>(port, "enqueue", { items: list.map((x) => ({ designId: x.id, copies: x.copies ?? 1 })) });
      return { queued: got.length, link: link(port), next: "The person prints the queue from Labels or Materials." };
    },
  },
];
