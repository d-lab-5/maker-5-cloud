import { test } from "node:test";
import assert from "node:assert/strict";
import { callTool, type Port } from "./tools";
import { CHAT_OPS } from "../labels/handler";

// claude.ai's label tools (ADR-0036): they call only what the labels
// function allows a chat, never print, change or delete.
function fakePort() {
  const calls: Array<{ field: string; op: string; args: Record<string, unknown> }> = [];
  const port: Port = {
    site: "https://example.org/",
    person: async () => ({}),
    async gql<T>(query: string, v?: Record<string, unknown>) {
      const field = query.includes("changeLabels") ? "changeLabels" : query.includes("labels(") ? "labels" : "materials";
      const op = String(v?.op), args = JSON.parse(String(v?.args ?? "{}"));
      calls.push({ field, op, args });
      const out: Record<string, unknown> = {
        folders: [{ id: "f-aaaaaaaaaa", name: "Christmas" }],
        designs: [{ id: "d-aaaaaaaaaa", name: "Tree", w: 50, h: 25 }],
        saveFolder: { id: "f-bbbbbbbbbb", name: args.name },
        saveDesign: { id: "d-cccccccccc", name: (args.design as Record<string, unknown>)?.name, w: 50, h: 25 },
        enqueue: [{ id: "j-d-d-cccccccccc" }],
        workspaces: [{ id: "t-aaaaaaaaaa", name: "Workshop", admin: true, lab: "general" }],
      };
      return { [field]: JSON.stringify(out[op] ?? null) } as T;
    },
  };
  return { port, calls };
}

test("make_label puts a label in a new folder and queues it; queue_labels queues; both only what a chat may", async () => {
  const { port, calls } = fakePort();
  const made = await callTool("make_label", { folderName: "Fuse board", name: "Q1", w: 18, h: 10, queue: 2,
    elements: [{ t: "symbol", x: 1, y: 1, id: "nfc15100/mcb", size: 8 }, { t: "text", x: 10, y: 7, text: "Q1", size: 4 }] }, port);
  assert.ok(!made.isError, made.content[0].text);
  assert.deepEqual(calls.map((c) => c.op), ["folders", "saveFolder", "saveDesign", "enqueue"]);
  const q = await callTool("queue_labels", { labels: [{ id: "d-aaaaaaaaaa", copies: 3 }] }, port);
  assert.ok(!q.isError, q.content[0].text);
  for (const c of calls.filter((x) => x.field !== "materials")) assert.ok(CHAT_OPS.has(c.op), c.op);
  const bad = await callTool("queue_labels", { labels: [{ id: "x" }] }, port);
  assert.ok(bad.isError);
});

test("label_symbols finds symbols in any language; catalogue lists only the organisation's lab", async () => {
  const { port } = fakePort();
  const got = JSON.parse((await callTool("label_symbols", { query: "disjoncteur" }, port)).content[0].text);
  assert.ok(got.symbols.some((s: { id: string }) => s.id === "nfc15100/mcb"));
  const xmas = JSON.parse((await callTool("label_symbols", { category: "scene", sub: "christmas" }, port)).content[0].text);
  assert.ok(xmas.symbols.length >= 8);
  const cats = JSON.parse((await callTool("catalogue", {}, port)).content[0].text) as Array<{ code: string }>;
  assert.ok(cats.some((c) => c.code === "plumbing/pipes") && !cats.some((c) => c.code.startsWith("sensors")));
});
