import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { activityFeed, repostMix } from "../lib/reposts.mjs";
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
    const reposters = sample(30).map((_, i) => ({ handle: "rep" + i }));
    const mix = repostMix({ launch, quotes, reposts, reposters });
    assert.equal(mix.count, expected);
    assert.deepEqual(mix.people, reposters.slice(0, expected));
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
  assert.deepEqual(repostMix(normalize(input)), { total: 9, count: 0, people: [] });
  input.launch.repostCount = -1;
  assert.throws(() => normalize(input), /repostCount/);
});

test("public accounts across the catalog fit the quota and exclude known quote authors", () => {
  for (const item of catalog) {
    const { count, people } = repostMix(item);
    assert.ok(count <= (item.reposts ?? 0));
    assert.ok(count <= Math.max(0, 25 - item.quotes.length));
    assert.equal(people.length, count);
    const seen = new Set([item.launch, ...item.quotes].map(q => q.handle.toLowerCase()));
    for (const person of people) {
      assert.ok(!seen.has(person.handle.toLowerCase()), item.launch.id);
      seen.add(person.handle.toLowerCase());
    }
  }
});

test("feed ordering keeps real accounts visible through playback without ranking them by time", () => {
  const quotes = ["q1", "q2"], people = ["a", "b", "c"];
  assert.deepEqual(activityFeed(quotes, people, "mixed"), ["q1", "a", "q2", "b", "c"]);
  assert.deepEqual(activityFeed([], people, "mixed"), people);
  assert.deepEqual(activityFeed(quotes, people, "delay"), [...quotes, ...people]);
  assert.deepEqual(activityFeed(quotes, people, "reposts"), [...people, ...quotes]);
  assert.equal(repostMix({ launch, quotes: sample(10), reposts: 30, reposters: [{handle:"a"}] }).count, 1);
});

test("mixed maps share the layout without assigning delays or overlapping portraits", () => {
  const layout = readFileSync(new URL("../lib/layout.js", import.meta.url), "utf8");
  const positions = vm.runInNewContext(layout + "\nlayoutNodes");
  for (const [w, h] of [[320, 280], [950, 440]]) {
    for (const count of [1, 15, 25]) {
      const quotes = sample(25 - count).map((q,i) => ({...q, delay:i*60, views:i}));
      const people = sample(count).map((_, i) => Object.freeze({handle: "rep" + i}));
      const points = positions([...quotes, ...people], 1800, w, h, true);
      assert.equal(points.length, 25);
      for (const [i, { x, y, size }] of points.entries()) {
        assert.ok(Math.abs(x) + size / 2 < w / 2 && Math.abs(y) + size / 2 < h / 2);
        for (const p of points.slice(0, i))
          assert.ok(Math.hypot(x - p.x, y - p.y) >= (size + p.size) / 2 + 7.999);
      }
      if (count > 1) assert.ok(points.slice(-count).some(p => Math.hypot(p.x / w, p.y / h) < 0.3));
    }
  }
});
