import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { repostMix } from "../lib/reposts.mjs";
import { normalize } from "../lib/normalize.mjs";
import { catalog } from "../site/catalog.mjs";

const launch = { id: "1", handle: "Launch", name: "Original", body: "" };
const sample = (n) => Array.from({ length: n }, (_, i) => ({ handle: "quote" + i }));

test("the full quote sample takes priority over repost counts", () => {
  for (const [n, reposts, expected] of [
    [10, 30, 15], [25, 30, 0], [30, 30, 0], [22, 2, 2], [0, 30, 25],
    [10, undefined, 0], [10, -1, 0], [10, 0, 0], [10, 1.5, 0],
  ]) {
    const quotes = sample(n);
    const mix = repostMix({ launch, quotes, reposts });
    assert.equal(mix.count, expected);
    assert.deepEqual(mix.people, []);
    assert.deepEqual(quotes, sample(n));
  }
});

test("new quotes displace reposts and account comparisons ignore case", () => {
  const reposters = ["LAUNCH", "Quote0", "alice", "Alice", "bob", "carol"].map(handle => ({ handle }));
  const item = { launch, quotes: sample(23), reposts: 50, reposters };
  assert.deepEqual(repostMix(item).people.map(p => p.handle), ["alice", "bob"]);
  item.quotes.push({ handle: "ALICE" });
  assert.deepEqual(repostMix(item).people.map(p => p.handle), ["bob"]);
});

test("imported counts are validated and do not generate identities", () => {
  const input = { launch: { ...launch, repostCount: 9 }, quotes: [] };
  assert.deepEqual(repostMix(normalize(input)), { total: 9, count: 9, people: [] });
  input.launch.repostCount = -1;
  assert.throws(() => normalize(input), /repostCount/);
});

test("public accounts across the catalog fit the quota and exclude known quote authors", () => {
  for (const item of catalog) {
    const { count, people } = repostMix(item);
    assert.ok(count <= (item.reposts ?? 0));
    assert.ok(count <= Math.max(0, 25 - item.quotes.length));
    assert.ok(people.length <= count);
    const seen = new Set([item.launch, ...item.quotes].map(q => q.handle.toLowerCase()));
    for (const person of people) {
      assert.ok(!seen.has(person.handle.toLowerCase()), item.launch.id);
      seen.add(person.handle.toLowerCase());
    }
  }
});

test("repost positions stay on the untimed perimeter at mobile and desktop sizes", () => {
  const layout = readFileSync(new URL("../lib/layout.js", import.meta.url), "utf8");
  const positions = vm.runInNewContext(layout + "\nrepostPositions");
  for (const [w, h] of [[320, 280], [950, 440]]) {
    for (let count = 1; count <= 25; count++) {
      const points = positions(count, w, h);
      assert.equal(points.length, count);
      for (const { x, y, size } of points) {
        assert.ok(Math.abs(Math.hypot(x / w, y / h) - 0.44) < 1e-6);
        assert.ok(Math.abs(x) + size / 2 < w / 2 && Math.abs(y) + size / 2 < h / 2);
      }
    }
  }
});
