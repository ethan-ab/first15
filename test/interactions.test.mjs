import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { quoteBatch, postLink, extendReplay } from "../site/verify.mjs";

const root = "2000000000000000000";
const links = Array.from({ length: 28 }, (_, i) => "https://x.com/demo/status/" + (BigInt(root) + BigInt(i)));
const id = (i) => postLink(links[i]).id;

test("the first batch skips duplicates, the original and archived links, preserving overflow in order", () => {
  const pasted = [links[0], links[1], links[2].slice(8), ...links.slice(2)].join("\n");
  const batch = quoteBatch(pasted, root, [{ id: id(1) }]);
  assert.equal(batch.known, 1);
  assert.deepEqual(batch.ids, links.slice(2, 27).map((url) => postLink(url).id));
  assert.deepEqual(batch.rest, [links[27]]);
  assert.equal(batch.remaining, 1);
  assert.deepEqual(quoteBatch(batch.rest.join("\n"), root).ids, [id(27)]);
  assert.throws(() => quoteBatch(links[1], root, [{ id: id(1) }]), /already/);
  assert.throws(() => quoteBatch("https://fake-x.com/demo/status/" + id(1), root), /direct X/);
  assert.equal(postLink(links[0].slice(8)).url, links[0]);
});

const base = {
  launch: { id: root, handle: "demo", views: 100, likes: 40, createdAt: "2026-12-01" },
  quotes: [{ id: id(2), delay: 10, quotedId: root }],
  checks: { [id(2)]: { parentCheck: "provider" } },
};
const more = {
  launch: { id: root, handle: "Demo" },
  quotes: [{ id: id(1), delay: 2, quotedId: root }, ...base.quotes],
};

test("adding quotes preserves provenance, orders new posts and cannot cross launches", () => {
  const extended = extendReplay(base, more);
  assert.deepEqual(extended.quotes.map((q) => q.id), [id(1), id(2)]);
  assert.equal(extended.added, 1);
  assert.equal(extendReplay(extended, more).added, 1);
  assert.equal(extended.checks, base.checks);
  assert.equal(base.quotes.length, 1);
  assert.throws(() => extendReplay(base, { ...more, launch: { id: root, handle: "other" } }), /author/);
  assert.throws(() => extendReplay(base, { ...more, quotes: [{ quotedId: id(1) }] }), /another/);
});

test("returning to the breakdown after extending a replay keeps the original benchmarks", () => {
  const source = readFileSync(new URL("../site/playground.js", import.meta.url), "utf8");
  const stats = vm.runInNewContext(source.split("host.addEventListener(")[0] + "\nstats", {
    document: { getElementById: (key) => key === "catalog"
      ? { textContent: JSON.stringify([base, { launch: { ...base.launch, id: id(3), likes: 30 } }]) }
      : { cloneNode: () => ({}) } },
    location: { hash: "" }, enrichReplay: () => {},
  });
  const [likes] = stats(extendReplay(base, more));
  assert.equal(likes.rank, 1);
  assert.equal(likes.median, 3000);
});

test("the same time boundary applies to creator search, affiliations, saved posts and export rows", () => {
  const source = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const rows = vm.runInNewContext(source + "\nreplayRows");
  const input = [
    { handle: "First", name: "One", delay: 10 },
    { handle: "Early", name: "Two", delay: 1500, team: true },
    { handle: "Late", name: "Three", delay: 1501, team: true },
  ];
  const names = (options) => Array.from(rows(input, 1500, { term: "", ...options }, (q) => q.team), (q) => q.handle);
  assert.deepEqual(names({}), ["First", "Early"]);
  assert.deepEqual(names({ term: "two", early: true }), ["Early"]);
  assert.deepEqual(names({ disclosuresOnly: true }), ["Early"]);
  assert.deepEqual(names({ saved: new Set(["early", "late"]) }), ["Early"]);
});
