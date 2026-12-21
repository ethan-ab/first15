import assert from "node:assert/strict";
import test from "node:test";
import { compare } from "../lib/compare.mjs";

const report = (id, handle, quotes) => ({
  launch: { id, handle, name: handle, body: "" },
  quotes,
});
const quote = (id, handle, views, delay = 0) => ({
  id,
  handle,
  name: handle,
  views,
  delay,
  body: "",
  likes: 0,
  followers: 0,
});

test("empty reports produce no creators", () => {
  assert.deepEqual(compare([]), []);
  assert.deepEqual(compare([report(1, "Brand", [])]), []);
});

test("counts distinct launches and brands while weighting each unique post once", () => {
  const reports = [
    report(1, "Brand", [
      { ...quote(10, "Alice", 100, 8), name: "Alice Smith" },
      quote(10, "Alice", 999, 999),
    ]),
    report("1", "BRAND", [quote("10", "alice", 999), quote(11, "ALICE", 2, 0)]),
    report(2, "brand", [quote("9007199254740992", "alice", 9, 3)]),
    report(3, "Other", [quote("9007199254740993", "Alice", 20, 2)]),
  ];
  const original = structuredClone(reports);
  const expected = [
    {
      handle: "Alice",
      name: "Alice Smith",
      launches: 3,
      brands: 2,
      medianViews: 14.5,
      medianDelay: 2.5,
      posts: ["10", "11", "9007199254740992", "9007199254740993"].map(
        (id) => `https://x.com/Alice/status/${id}`,
      ),
    },
  ];
  assert.deepEqual(compare(reports), expected);
  assert.deepEqual(compare([...reports, ...reports]), expected);
  assert.deepEqual(reports, original);
});

test("ranks by launches, then median views, then handle for ties", () => {
  const rows = compare([
    report(1, "A", [
      quote(10, "Spike", 10000),
      quote(11, "Spike", 2),
      quote(12, "Spike", 9),
      quote(13, "Zed", 10),
      quote(14, "Ada", 10),
      quote(15, "Regular", 0),
    ]),
    report(2, "A", [quote(16, "regular", 0)]),
  ]);
  assert.deepEqual(
    rows.map((r) => [r.handle, r.medianViews]),
    [
      ["Regular", 0],
      ["Ada", 10],
      ["Zed", 10],
      ["Spike", 9],
    ],
  );
});

test("missing metrics are independent of measured zeros", () => {
  const [first, second] = compare([
    report(1, "A", [quote(10, "Absent", null, null), quote(11, "Zero", 0, null), quote(12, "Zero", null, 4)]),
  ]);
  assert.deepEqual([first.medianViews, first.medianDelay], [0, 4]);
  assert.deepEqual([second.medianViews, second.medianDelay], [null, null]);
});
