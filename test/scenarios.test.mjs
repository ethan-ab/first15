import test from "node:test";
import assert from "node:assert/strict";
import { makeCorpus } from "./fixtures.mjs";

test("synthetic imports are reproducible and independent", () => {
  const corpus = makeCorpus();
  assert.deepEqual(corpus, makeCorpus());
  corpus.repeat.quotes[0].views = 1;
  assert.equal(corpus.first.quotes[0].views, 200);
});

test("normalize filters irrelevant quotes, keeps distinct posts and preserves tie order", async () => {
  const { normalize } = await import("../lib/normalize.mjs");
  const { first } = makeCorpus();
  const result = normalize(first);
  assert.equal(result.launch.id, "100");
  assert.deepEqual(
    result.quotes.map((q) => [q.id, q.delay]),
    [
      ["106", 0],
      ["108", 10],
      ["102", 10],
      ["109", 30],
    ],
  );
  assert.deepEqual(normalize(structuredClone(result)), result);
});

test("normalize accepts an empty launch and rejects malformed reports", async () => {
  const { normalize } = await import("../lib/normalize.mjs");
  const { empty, malformed } = makeCorpus();
  assert.deepEqual(normalize(empty).quotes, []);
  for (const input of malformed) assert.throws(() => normalize(input));
});

test("compare produces no authors for empty inputs", async () => {
  const { compare } = await import("../lib/compare.mjs");
  assert.deepEqual(compare([]), []);
  assert.deepEqual(compare([makeCorpus().empty]), []);
});

const count = (value) => (Array.isArray(value) ? value.length : value);

test("compare counts each launch once and merges the same author across brands", async () => {
  const { compare } = await import("../lib/compare.mjs");
  const { first, second, third } = makeCorpus();
  // Supply clean posts directly so compare can run independently of normalize.
  first.quotes = first.quotes.filter((q) => q.handle === "alex").reverse();
  const rows = compare([first, structuredClone(first), second, third]);
  const matches = rows.filter((row) => row.handle === "alex");
  assert.equal(matches.length, 1);
  const [alex] = matches;
  assert.equal(alex.name, "alex");
  assert.equal(count(alex.launches), 3);
  assert.equal(count(alex.brands), 2);
  assert.equal(count(alex.posts), 4);
  assert.equal(alex.medianViews, 300);
  assert.equal(alex.medianDelay, 40);
});
