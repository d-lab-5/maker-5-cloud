import { test } from "node:test";
import assert from "node:assert/strict";
import { Refused } from "./stock";
import { connectorFields, connectorWords, hasConnector } from "./connectors";
import { CONNECTOR_LIST } from "./connectors.generated";

// ADR-0029.
test("connectors come from the ontology's list, grouped, named in three languages", () => {
  const usbc = CONNECTOR_LIST.find((c) => c.code === "usb-c")!;
  assert.equal(usbc.group, "usb");
  assert.ok(usbc.label.en && usbc.label.de && usbc.label.fr);
  assert.equal(new Set(CONNECTOR_LIST.map((c) => c.code)).size, CONNECTOR_LIST.length, "codes are unique");
  for (const c of CONNECTOR_LIST.filter((x) => x.group)) assert.ok(CONNECTOR_LIST.some((g) => g.code === c.group && !g.group), c.code);
});

test("an article's connectors: known codes, plug or socket, counted, the same ones merged", () => {
  assert.deepEqual(connectorFields([{ c: "usb-a", side: "plug" }, { c: "usb-c", side: "plug" }]), [{ c: "usb-a", side: "plug" }, { c: "usb-c", side: "plug" }]);
  assert.deepEqual(connectorFields([{ c: "schuko", side: "socket", n: 3 }, { c: "schuko", side: "socket", n: 3 }]), [{ c: "schuko", side: "socket", n: 6 }]);
  assert.deepEqual(connectorFields([]), []);
  assert.throws(() => connectorFields([{ c: "usb" }]), Refused, "a group is no connector");
  assert.throws(() => connectorFields([{ c: "warp-drive" }]), Refused);
  assert.throws(() => connectorFields([{ c: "usb-c", side: "both" }]), Refused);
  assert.throws(() => connectorFields([{ c: "usb-c", n: 0 }]), Refused);
  assert.throws(() => connectorFields(Array.from({ length: 21 }, () => ({ c: "usb-c" }))), Refused);
});

test("an article is found by its connectors, by name, alias or group", () => {
  const cable = [{ c: "barrel-55-21", side: "plug" as const }];
  assert.match(connectorWords(cable), /Hohlstecker/);
  assert.match(connectorWords(cable), /arduino/);
  assert.ok(hasConnector(cable, "barrel-55-21"));
  assert.ok(hasConnector(cable, "dc"), "its group");
  assert.ok(!hasConnector(cable, "usb"));
  assert.ok(hasConnector(cable, ""));
});
