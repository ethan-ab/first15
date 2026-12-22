import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../site/catalog.mjs";
import { earlierWindow } from "../site/verify.mjs";
import { directQuote, mergeProofs } from "../scripts/refresh-early.mjs";
import { postMillis, launchQuotes, earlyQuotes } from "../lib/post-time.mjs";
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
    { id: root }, { quote: { ...t.quote, id } }, { quote: undefined, replying_to_status: root }, { retweet: true },
    { quote: { ...t.quote, created_timestamp: t.created_timestamp } },
    { author: { ...t.author, id: "maker" } }, { author: { ...t.author, protected: true } },
    { created_timestamp: t.created_timestamp + 1 },
  ]) assert.equal(directQuote(id, { ...t, ...patch }, launch), null);
  assert.ok(directQuote(...response(86400000 * 9, "late"), launch));
  // A reply that also quotes the launch counts as a quote on X.
  assert.ok(directQuote(id, { ...t, replying_to_status: root }, launch));
  assert.equal(directQuote(...response(-1, "early"), launch), null);
});

test("first-day links extend the replay without counting as early evidence", () => {
  const quote = directQuote(...response(86400000, "late"), launch);
  assert.deepEqual(launchQuotes({ launch, quotes: [quote] }), [quote]);
  assert.deepEqual(earlyQuotes({ launch, quotes: [quote] }), []);
  const data = { launches: new Map([[root, launch]]), early: {}, samples: {}, archive: [] };
  assert.equal(mergeProofs(data, [response(86400000, "late")]).added, 1);
});

test("Ideogram and Voyager retain the early quotes missed by samples starting over 20 hours late", () => {
  for (const [id, quote, delay] of [
    ["2130708995627507861", "2130710077287846020", 257],
    ["2118048598957109303", "2118049399280644239", 190],
  ]) {
    const item = catalog.find(s => s.launch.id === id);
    const replay = launchQuotes(item);
    assert.ok(item.verifiedEarly.some(([q]) => q === quote));
    assert.ok(replay.length >= 18);
    assert.ok(replay[0].delay <= delay);
  }
});

test("Ava Studio's quote at 25m 22s joins the replay and its earlier reply is excluded", () => {
  const item = catalog.find(s => s.launch.id === "2105336177939415072");
  assert.ok(!item.quotes.some(q => q.id === "2105337114372309136"));
  assert.ok(!item.verifiedEarly.some(([id]) => id === "2105337114372309136"));
  assert.ok(item.quotes.some(q => q.id === "2105342564886782368" && q.delay === 1522));
  assert.ok(launchQuotes(item).some(q => q.id === "2105342564886782368"));
  assert.ok(!earlyQuotes(item).some(q => q.id === "2105342564886782368"));
});

test("the next search includes the entire earliest second to catch ties", () => {
  const quotes = [{ id: "2133235221554414073" }];
  const next = earlierWindow(root, quotes);
  assert.equal(Date.parse(next.end), postMillis(quotes[0].id));
  assert.ok(new URL(next.url).searchParams.get("q").endsWith("until_time:" + (Math.floor(postMillis(quotes[0].id) / 1000) + 1)));
  assert.equal(earlierWindow(root, []), null);
});

test("the first 25 minutes and the full replay both require a direct parent", () => {
  const [late, post] = response(2000000, "creator");
  const [other, reply] = response(1000, "reader");
  const data = {
    launches: new Map([[root, launch]]), early: {}, archive: [],
    samples: { [root]: [{ id: late, handle: "creator", parentCheck: "provider" },
      { id: other, handle: "reader", parentCheck: "provider" }] },
  };
  const invalid = mergeProofs(data, [[late, { ...post, quote: undefined }],
    [other, { ...reply, quote: undefined, replying_to_status: root }]]);
  assert.deepEqual(invalid.conflicts, [{ id: late, root }, { id: other, root }]);
  assert.equal(invalid.upgraded, 0);
  assert.equal(data.samples[root].length, 2);
  assert.deepEqual(mergeProofs(data, [[late, undefined]]).conflicts, []);
  const valid = mergeProofs(data, [[late, post]]);
  assert.equal(valid.upgraded, 1);
  assert.equal(valid.added, 0);
  assert.deepEqual(data.early, {});
});

test("a result from an older launch does not end a newer launch's search", async () => {
  const hour = 3600000n << 22n;
  const older = { launch: { id: String(BigInt(root) - hour) } };
  const last = response(600000, "later")[0];
  const oldPost = String(BigInt(last) - hour);
  const first = response(5000, "earlier")[0];
  const pages = [[last, oldPost], [first], []];
  const queue = searchWindows([older, { launch }]);
  const searches = [], results = [];
  await collectWindows(queue, async (_, batch) => {
    searches.push(batch.map(w => w.root));
    return pages.shift();
  }, async step => results.push(step));
  assert.deepEqual(searches[1], [root, older.launch.id]);
  assert.deepEqual(results[0].finished, []);
  assert.deepEqual(results[1].candidates.get(root), [first]);
  assert.deepEqual(results[2].finished, [root, older.launch.id]);
});

test("recovered video replays preserve early evidence and exclude rejected posts", () => {
  for (const [id, minPosts, first, last] of [
    ["2133232181715796210", 90, 229, 612],
    ["2108608631696740793", 59, 96, 456],
    ["2113681863109939271", 30, 35, 1091],
  ]) {
    const item = catalog.find(s => s.launch.id === id);
    const map = launchQuotes(item);
    assert.ok(item.verifiedEarly.length >= minPosts);
    assert.equal(map.length, 25);
    assert.ok(map[0].delay <= first && map[24].delay <= last);
  }
  const rejected = new Set(["2107894039626277339", "2116249465439113663"]);
  for (const item of catalog) {
    assert.ok(!item.quotes.some(q => rejected.has(q.id)), item.launch.id);
  }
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
