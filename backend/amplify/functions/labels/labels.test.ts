import { test } from "node:test";
import assert from "node:assert/strict";
import type { Db, Row } from "./store";
import { isWrite, run } from "./handler";

// A person's labels (ADR-0035, ADR-0036): the queue, folders and designed
// labels, on a table faked in memory. Owners and codes are invented.

function memory(): Db & { rows: Map<string, Row> } {
  const rows = new Map<string, Row>();
  const k = (o: string, i: string) => `${o}\u0000${i}`;
  return {
    rows,
    async get(o, i) { return rows.get(k(o, i)); },
    async put(r) { rows.set(k(r.owner, r.id), structuredClone(r)); },
    async del(o, i) { rows.delete(k(o, i)); },
    async list(o, p) { return [...rows.values()].filter((r) => r.owner === o && r.id.startsWith(p)); },
  };
}
const T1 = "t-example1abc";
const site = (owner = "sub-ann") => ({ owner, chat: false, tenants: new Set([T1]) });
const chat = (owner = "sub-ann") => ({ ...site(owner), chat: true });

test("one queue for code labels from an organisation and designed labels", async () => {
  const db = memory();
  const f = await run("saveFolder", { name: "Christmas" }, site(), db) as { id: string };
  const d = await run("saveDesign", { folderId: f.id, name: "Tree", w: 50, h: 25,
    els: [{ t: "text", x: 5, y: 10, text: "Joyeux Noël", size: 4 }, { t: "symbol", x: 30, y: 2, id: "scene/christmas-tree", size: 18 }] }, site(), db) as { id: string };
  await run("enqueue", { items: [{ code: "k3v9j6", size: "box", tenantId: T1, title: "Box 1" }, { designId: d.id, copies: 3 }] }, site(), db);
  await run("enqueue", { items: [{ code: "K3V9J6", size: "box", tenantId: T1 }, { designId: d.id }] }, site(), db);
  const q = await run("queue", {}, site(), db) as Array<{ id: string; kind: string; copies: number; w?: number }>;
  assert.deepEqual(q.map((j) => [j.kind, j.copies]).sort(), [["code", 1], ["design", 4]]);
  assert.equal(q.find((j) => j.kind === "design")!.w, 50);
  await run("dequeue", { ids: [{ id: `j-d-${d.id}`, copies: 3 }] }, site(), db);
  assert.equal((await run("queue", {}, site(), db) as Array<{ copies: number; kind: string }>).find((j) => j.kind === "design")!.copies, 1);
  assert.deepEqual(await run("clearQueue", {}, site(), db), { removed: 2 });
});

test("each person sees only their own labels", async () => {
  const db = memory();
  const f = await run("saveFolder", { name: "Mine" }, site("sub-ann"), db) as { id: string };
  assert.deepEqual(await run("folders", {}, site("sub-bob"), db), []);
  await assert.rejects(run("saveDesign", { folderId: f.id, w: 20, h: 10 }, site("sub-bob"), db), /No such folder/);
});

test("a designed label is data only, in range", async () => {
  const db = memory();
  const f = await run("saveFolder", { name: "Board" }, site(), db) as { id: string };
  const bad: Array<[unknown, RegExp]> = [
    [{ t: "svg", d: "<script>" }, /text, symbol, qr, line or rect/],
    [{ t: "symbol", x: 1, y: 1, id: "<b>x</b>", size: 5 }, /symbol is named/],
    [{ t: "text", x: 1, y: 1, text: "x".repeat(201), size: 3 }, /at most 200/],
    [{ t: "text", x: 999, y: 1, text: "far", size: 3 }, /x is a number/],
    [{ t: "text", x: 1, y: 1, text: "r", size: 3, rot: 45 }, /rot is/],
  ];
  for (const [el, why] of bad) await assert.rejects(run("saveDesign", { folderId: f.id, w: 40, h: 20, els: [el] }, site(), db), why);
  await assert.rejects(run("saveDesign", { folderId: f.id, w: 400, h: 20 }, site(), db), /width/);
  const ok = await run("saveDesign", { folderId: f.id, w: 40, h: 20, els: [{ t: "qr", x: 1, y: 1, size: 12, data: "https://example.org/x", extra: 1 }] }, site(), db) as unknown as { els: object[] };
  assert.deepEqual(ok.els, [{ t: "qr", x: 1, y: 1, size: 12, data: "https://example.org/x" }]);
});

test("from a chat: read, make and queue; never change, delete or empty the queue", async () => {
  const db = memory();
  const f = await run("saveFolder", { name: "Fuse board" }, chat(), db) as { id: string };
  const d = await run("saveDesign", { folderId: f.id, name: "Q1", w: 18, h: 10 }, chat(), db) as { id: string };
  await run("enqueue", { items: [{ designId: d.id }] }, chat(), db);
  await assert.rejects(run("saveDesign", { id: d.id, folderId: f.id, w: 18, h: 10 }, chat(), db), /made, not changed/);
  await assert.rejects(run("saveFolder", { id: f.id, name: "x" }, chat(), db), /made, not renamed/);
  for (const op of ["deleteDesign", "deleteFolder", "dequeue", "clearQueue"])
    await assert.rejects(run(op, { id: d.id, ids: [] }, chat(), db), /on the site/);
});

test("a code label names one of the person's organisations, a folder with labels stays", async () => {
  const db = memory();
  await assert.rejects(run("enqueue", { items: [{ code: "ABCD12", size: "box", tenantId: "t-someoneelse" }] }, site(), db), /not one of yours/);
  await assert.rejects(run("enqueue", { items: [{ code: "ABCD12", size: "huge" }] }, site(), db), /size is one of/);
  const f = await run("saveFolder", { name: "Keep" }, site(), db) as { id: string };
  const d = await run("saveDesign", { folderId: f.id, w: 20, h: 10 }, site(), db) as { id: string };
  await assert.rejects(run("deleteFolder", { id: f.id }, site(), db), /still has labels/);
  await run("enqueue", { items: [{ designId: d.id }] }, site(), db);
  await run("deleteDesign", { id: d.id }, site(), db);
  assert.deepEqual(await run("queue", {}, site(), db), []);            // its queue entry goes with it
  assert.deepEqual(await run("deleteFolder", { id: f.id }, site(), db), { id: f.id, deleted: true });
});

test("a write is known by the field Gen 2 puts at the top of the event, or by info", () => {
  assert.equal(isWrite({ fieldName: "changeLabels" }), true);
  assert.equal(isWrite({ fieldName: "labels" }), false);
  assert.equal(isWrite({ info: { fieldName: "changeLabels" } }), true);
  assert.equal(isWrite({}), false);
});
