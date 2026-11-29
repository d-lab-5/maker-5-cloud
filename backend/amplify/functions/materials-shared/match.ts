// Is this line of a supplier's order already ours? The cloud's side of the
// edge's suppliers.preview (ADR-0024), for claude.ai, which reads order mails
// through the MCP server and checks them here before anything is written.
//
// Pure: the rules are tested on their own, store.ts brings the rows.

import { lineKey } from "./orders";

/** Word overlap above which a name is shown as a candidate … */
export const SIMILAR = 0.34;
/** … and above which it is taken as the same part. */
export const LIKELY = 0.6;
export const MAX_CHECK_LINES = 50;

const STOP = new Set(["and", "und", "et", "the", "der", "die", "das", "de", "du", "la", "le", "les", "für", "fur", "for", "pour",
  "with", "mit", "avec", "of", "x", "pcs", "stück", "stk", "set", "pack", "ac", "dc", "von", "en", "à", "a"]);

const plain = (s: string) => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const words = (s: string) => new Set(plain(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w)));

/** How alike two names are: shared words over all words, the brand (first word) counting twice. */
export function score(a: string, b: string): number {
  const wa = words(a), wb = words(b);
  if (!wa.size || !wb.size) return 0;
  const fa = plain(a).split(" ")[0], fb = plain(b).split(" ")[0];
  const bonus = fa && fa === fb ? 1 : 0;
  const both = [...wa].filter((w) => wb.has(w)).length;
  const all = new Set([...wa, ...wb]).size;
  return Math.round(((both + bonus) / (all + bonus)) * 100) / 100;
}

export interface StockRow { id: string; name: string; mpn?: string; supplierRefs?: string[] }
export interface ExpectedRow { id: string; key: string; status: string; title: string; articleId?: string; supplier: string; orderRef: string }
export interface CheckLine { title: string; sku?: string }

export interface LineCheck {
  title: string; sku?: string;
  /** The same article for sure: by the shop's number, the maker's part number, or its whole name in the title. */
  match?: { id: string; name: string; by: "shop" | "mpn" | "name" };
  /** Up to three that look alike, best first. */
  candidates: { id: string; name: string; score: number }[];
  /** This very line was imported before (same shop, order and number or title). */
  expected?: { id: string; status: string; articleId?: string };
  /** What to do, if the person agrees. */
  proposal: "link" | "expect" | "skip";
  articleId?: string;
}

/** One line against the stock and what is expected. */
export function checkLine(line: CheckLine, supplier: string, orderRef: string, stock: StockRow[], expected: ExpectedRow[]): LineCheck {
  const sku = line.sku ? String(line.sku).trim().toUpperCase() : undefined;
  const title = String(line.title ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, 200);
  const known = expected.find((x) => x.key === lineKey(supplier, orderRef, { sku, title }));
  let match: LineCheck["match"];
  if (sku) {
    const ref = `${supplier}:${sku}`;
    const a = stock.find((s) => (s.supplierRefs ?? []).includes(ref));
    if (a) match = { id: a.id, name: a.name, by: "shop" };
  }
  if (!match && sku && sku.length >= 5) {
    const a = stock.find((s) => String(s.mpn ?? "").toUpperCase() === sku);
    if (a) match = { id: a.id, name: a.name, by: "mpn" };
  }
  if (!match) {
    const t = ` ${plain(title)} `;
    for (const s of stock) {
      const n = plain(s.name);
      if (n.length >= 8 && (n === t.trim() || t.includes(` ${n} `)) && (!match || n.length > plain(match.name).length)) {
        match = { id: s.id, name: s.name, by: "name" };
      }
    }
  }
  const candidates = match ? [] : stock
    .map((s) => ({ id: s.id, name: s.name, score: score(title, s.name) }))
    .filter((c) => c.score >= SIMILAR)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const out: LineCheck = { title, sku, match, candidates, proposal: "expect" };
  if (known) {
    out.expected = { id: known.id, status: known.status, articleId: known.articleId };
    out.proposal = "skip";                       // read before: nothing to add again
    out.articleId = known.articleId;
  } else if (match) {
    out.proposal = "link";                       // ours already: the shop's number onto it, and expect it if bought again
    out.articleId = match.id;
  } else if (candidates[0] && candidates[0].score >= LIKELY) {
    out.articleId = candidates[0].id;            // likely the same: the person says
  }
  return out;
}

/** Whether this order was read before, and each of its lines. */
export function checkOrder(supplier: string, orderRef: string, lines: CheckLine[], stock: StockRow[], expected: ExpectedRow[]) {
  const before = expected.filter((x) => x.supplier === supplier && x.orderRef === orderRef);
  return {
    supplier, orderRef,
    alreadyRead: before.length > 0,
    linesBefore: before.length,
    lines: lines.slice(0, MAX_CHECK_LINES).map((l) => checkLine(l, supplier, orderRef, stock, expected)),
  };
}
