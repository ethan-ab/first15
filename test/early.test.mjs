import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../site/catalog.mjs";
import { earlierWindow } from "../site/verify.mjs";
import { directQuote, mergeProofs } from "../scripts/refresh-early.mjs";
import { postMillis, launchQuotes } from "../lib/post-time.mjs";
import { collectWindows, searchWindows } from "../scripts/early-windows.mjs";

const root = "2133230697686978860";
const launch = { id: root, handle: "Tristanrhee3" };
function response(ms, handle) {
  const id = String(BigInt(root) + (BigInt(ms) << 22n));
  return [id, {
    id, text: "Quote", created_timestamp: Math.floor(postMillis(id) / 1000),
    author: { id: handle, screen_name: handle },
    quote: { id: root, author: { id: "maker" } },
  }];
}

test("Launchpoint retains the evidence beyond the first batch and map limit", () => {
  const item = catalog.find(s => s.launch.id === root);
  const people = new Map();
  for (const [id, handle] of item.verifiedEarly) {
    if (!people.has(handle.toLowerCase())) people.set(handle.toLowerCase(), id);
  }
  assert.ok(item.verifiedEarly.length >= 38);
  assert.ok(people.size >= 37);
  assert.deepEqual(item.quotes.map(q => q.id), [...people.values()].slice(0, 25));
  assert.ok(item.quotes[0].delay <= 146);
  assert.ok(item.quotes[24].delay <= 792);
  assert.ok(item.verifiedEarly.some(([id]) => id === "2133235221554414073"));
});

test("later imports can replace the whole displayed page without losing repeated authors or posts", () => {
  const data = { launches: new Map([[root, launch]]), early: {}, samples: {}, archive: [] };
  const pages = Array.from({ length: 38 }, (_, n) => response(1000 * (n + 1), "person" + (n || 1)));
  const latest = pages.slice(-8).reverse();
  assert.equal(mergeProofs(data, latest).added, 8);
  assert.equal(mergeProofs(data, pages.toReversed()).added, 30);
  assert.equal(mergeProofs(data, latest).added, 0);
  assert.equal(data.early[root].length, 38);
  const selected = launchQuotes({ launch, quotes: data.early[root] });
  assert.equal(selected.length, 25);
  assert.equal(selected[0].id, pages[0][0]);
  assert.equal(selected.at(-1).id, pages[25][0]);
});

test("only direct quotes with the requested ID, exact parent and valid time are admitted", () => {
  const [id, t] = response(1500000, "creator");
  assert.equal(directQuote(id, t, launch).id, id);
  for (const patch of [
    { id: root }, { quote: { ...t.quote, id } }, { replying_to_status: root }, { retweet: true },
    { author: { ...t.author, id: "maker" } }, { author: { ...t.author, protected: true } },
    { created_timestamp: t.created_timestamp + 1 },
  ]) assert.equal(directQuote(id, { ...t, ...patch }, launch), null);
  assert.equal(directQuote(...response(1500001, "late"), launch), null);
  assert.equal(directQuote(...response(-1, "early"), launch), null);
});

test("the next search includes the entire earliest second to catch ties", () => {
  const quotes = [{ id: "2133235221554414073" }];
  const next = earlierWindow(root, quotes);
  assert.equal(Date.parse(next.end), postMillis(quotes[0].id));
  assert.ok(new URL(next.url).searchParams.get("q").endsWith("until_time:" + (Math.floor(postMillis(quotes[0].id) / 1000) + 1)));
  assert.equal(earlierWindow(root, []), null);
});

test("a full page from one launch cannot hide an older launch or terminate a short page early", async () => {
  const older = { launch: { id: String(BigInt(root) - (3600000n << 22n)) } };
  const queue = searchWindows([older, { launch }]);
  const earlier = response(2000, "early")[0];
  const first = response(900000, "late")[0];
  const olderQuote = String(BigInt(older.launch.id) + (5000n << 22n));
  const pages = [[root, first], [first, earlier], [earlier], [olderQuote], []];
  const found = new Set(), finished = [];
  await collectWindows(queue, async () => pages.shift(), async step => {
    for (const posts of step.candidates.values()) for (const id of posts) found.add(id);
    finished.push(...step.finished);
  });
  assert.deepEqual([...found], [first, earlier, olderQuote]);
  assert.deepEqual(finished, [root, older.launch.id]);
  assert.equal(pages.length, 0);
  await assert.rejects(collectWindows(queue, async () => null, () => assert.fail()), /array/);
});
