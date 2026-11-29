import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_PICTURES, ownerKind, pictureFields, pictureKey, roomFor } from "./pictures";

test("a picture is a JPEG, PNG or WebP of up to 8 MB", () => {
  assert.deepEqual(pictureFields({ type: "IMAGE/JPEG", size: 1000 }), { type: "image/jpeg", size: 1000 });
  assert.throws(() => pictureFields({ type: "application/pdf", size: 1000 }), /JPEG/);
  assert.throws(() => pictureFields({ type: "image/png", size: 9 * 1024 * 1024 }), /8 MB/);
});

test("a part keeps a few pictures, under its own key", () => {
  const six = Array.from({ length: MAX_PICTURES }, (_, i) => ({ id: `${i}`.padStart(12, "0"), type: "image/jpeg", size: 1, at: "", by: "" }));
  assert.doesNotThrow(() => roomFor(six.slice(1)));
  assert.throws(() => roomFor(six), /at most/);
  assert.equal(ownerKind("a-23456789ab"), "article");
  assert.equal(ownerKind("u-23456789ab"), "unit");
  assert.throws(() => ownerKind("x-1"));
  assert.equal(pictureKey("t-1", "u-23456789ab", "abc"), "pictures/t-1/u-23456789ab/abc");
});
