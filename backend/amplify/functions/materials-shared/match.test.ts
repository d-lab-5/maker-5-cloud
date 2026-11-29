import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLine, checkOrder, score, type ExpectedRow, type StockRow } from "./match";
import { lineKey } from "./orders";

// Is a supplier's line already ours (ADR-0024, ADR-0025). Every name and number is invented.

const stock: StockRow[] = [
  { id: "a-aaaaaaaaaa", name: "Example dLAN 1200 WiFi Starter Kit", supplierRefs: ["shop.example.org:100001"] },
  { id: "a-bbbbbbbbbb", name: "Example tactile switch", mpn: "TS-6X6-EX" },
  { id: "a-cccccccccc", name: "Example MKR WiFi 1010" },
];

test("names that share their words and brand score high, others low", () => {
  assert.ok(score("EXAMPLE dLAN 1200+ WiFi ac Starter", "Example dLAN 1200 WiFi Starter Kit") >= 0.6);
  assert.ok(score("Other brand cable", "Example tactile switch") < 0.34);
  assert.equal(score("", "anything"), 0);
});

test("the shop's number is a sure match, then the maker's part number, then the whole name", () => {
  assert.equal(checkLine({ title: "whatever", sku: "100001" }, "shop.example.org", "R-1", stock, []).match?.by, "shop");
  assert.equal(checkLine({ title: "a switch", sku: "ts-6x6-ex" }, "shop.example.org", "R-1", stock, []).match?.by, "mpn");
  const byName = checkLine({ title: "Example MKR WiFi 1010 with headers" }, "shop.example.org", "R-1", stock, []);
  assert.equal(byName.match?.id, "a-cccccccccc");
  assert.equal(byName.proposal, "link");
});

test("a likely name is a candidate the person decides on, not a match", () => {
  const c = checkLine({ title: "EXAMPLE dLAN 1200+ WiFi ac Starter" }, "elv.example.org", "R-2", stock, []);
  assert.equal(c.match, undefined);
  assert.equal(c.candidates[0].id, "a-aaaaaaaaaa");
  assert.equal(c.articleId, "a-aaaaaaaaaa");
  assert.equal(c.proposal, "expect");
});

test("a line read before is skipped, and the order is marked as read", () => {
  const expected: ExpectedRow[] = [{
    id: "o-1", key: lineKey("shop.example.org", "R-3", { sku: "B0EXAMPLE1", title: "x" }), status: "open", title: "x",
    supplier: "shop.example.org", orderRef: "R-3",
  }];
  const r = checkOrder("shop.example.org", "R-3", [{ title: "x", sku: "b0example1" }, { title: "something new" }], stock, expected);
  assert.equal(r.alreadyRead, true);
  assert.equal(r.lines[0].proposal, "skip");
  assert.equal(r.lines[1].proposal, "expect");
});
