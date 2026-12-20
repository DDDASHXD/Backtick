import assert from "node:assert/strict";
import { test } from "node:test";
import { edgeSpeed } from "../lib/table-touch";

test("holding a range only scrolls near the visible edges, in either direction", () => {
  assert.equal(edgeSpeed(220, 100, 340), 0);
  assert.ok(edgeSpeed(105, 100, 340) < 0);
  assert.ok(edgeSpeed(335, 100, 340) > 0);
  assert.ok(edgeSpeed(335, 100, 340) > edgeSpeed(310, 100, 340));
  assert.equal(edgeSpeed(500, 100, 340), 12);
  assert.equal(edgeSpeed(0, 100, 340), -12);
});
