import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { launchQuotes } from "../lib/post-time.mjs";
import { repostMix } from "../lib/reposts.mjs";
import { quoteBatch, postLink, extendReplay, launchWindow } from "../site/verify.mjs";

const root = "2000000000000000000";
const links = Array.from({ length: 28 }, (_, i) => "https://x.com/demo/status/" + (BigInt(root) + BigInt(i)));
const id = (i) => postLink(links[i]).id;
const { installSearch, installDialog } = vm.runInNewContext(
  readFileSync(new URL("../app.js", import.meta.url), "utf8") + "\n({ installSearch, installDialog })",
  { Event },
);

test("clearing a search restores focus and updates results once, respecting text composition", () => {
  const input = new EventTarget(), clear = {};
  const updates = [];
  let focused = false;
  input.focus = () => { focused = true; };
  input.addEventListener("input", () => updates.push([input.value, focused]));
  installSearch(input, clear);
  input.value = "demo";
  input.onkeydown({ key: "Escape", isComposing: true });
  assert.equal(input.value, "demo");
  clear.onclick();
  focused = false;
  input.value = "another";
  const escape = { key: "Escape", preventDefault() {} };
  input.onkeydown(escape);
  input.onkeydown(escape);
  assert.deepEqual(updates, [["", true], ["", true]]);
});

test("a backdrop click dismisses the panel but dragging text out of it does not", () => {
  const dialog = new EventTarget(), close = {};
  let dismissals = 0;
  dialog.close = () => dismissals++;
  dialog.getBoundingClientRect = () => ({ top: 20, bottom: 300, left: 20, right: 300 });
  installDialog(dialog, close);
  const at = (type, x) => dialog.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: 50 }));
  at("pointerdown", 50);
  at("click", 5);
  at("pointerdown", 5);
  at("click", 50);
  assert.equal(dismissals, 0);
  at("pointerdown", 5);
  at("click", 5);
  assert.equal(dismissals, 1);
  close.onclick();
  assert.equal(dismissals, 2);
});

test("X search uses the post time in UTC and newest-first results are batched oldest first", () => {
  const window = launchWindow("2132534213522149429");
  assert.ok(window.start.startsWith("2026-12-14T17:52:31."));
  assert.equal(Date.parse(window.end) - Date.parse(window.start), 1500000);
  const params = new URL(window.url).searchParams;
  assert.equal(params.get("f"), "live");
  assert.equal(params.get("q"), "quoted_tweet_id:2132534213522149429 since_time:1797270751 until_time:1797272252");
  const batch = quoteBatch(links.toReversed().join("\n"), root);
  assert.deepEqual(batch.ids, links.slice(1, 26).map((url) => postLink(url).id));
  assert.deepEqual(batch.rest, links.slice(26));
});

test("coverage counts stay short, stale aggregate counts are omitted and missing data stays unknown", () => {
  const coverage = vm.runInNewContext(readFileSync(new URL("../app.js", import.meta.url), "utf8") + "\nsampleCoverage");
  const late = coverage({ quoteCount: 4220 }, [{ delay: 185580 }]);
  assert.equal(late.count, "1 of 4,220 quotes");
  assert.equal(late.timing, "Starts at +2d 3h 33m");
  assert.equal(coverage({ quoteCount: 1 }, [{ delay: 1 }, { delay: 2 }]).count, "2 quotes");
  assert.equal(coverage({}, []).timing, "No quotes yet");
});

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

test("activity bars start at an observed time, including the last second of the replay", () => {
  const bins = vm.runInNewContext(readFileSync(new URL("../app.js", import.meta.url), "utf8") + "\ntimelineBins");
  const posts = [15, 16, 25, 120].map((delay) => ({ delay }));
  assert.deepEqual(Array.from(bins(posts, 120), (b) => [b.first, b.count]), [[15, 2], [25, 1], [120, 1]]);
  assert.equal(bins([], 60).length, 0);
});

test("short timelines keep six distinct tick labels", () => {
  const short = vm.runInNewContext(readFileSync(new URL("../app.js", import.meta.url), "utf8") + "\nshortTime");
  assert.deepEqual([0, 24, 48, 72, 96, 120].map(short), ["0", "24s", "48s", "1:12", "1:36", "2m"]);
  for (let duration = 60; duration <= 3600; duration += 60) {
    const ticks = Array.from({ length: 6 }, (_, index) => short(index * duration / 5));
    assert.equal(new Set(ticks).size, ticks.length);
  }
});

const base = {
  launch: { id: root, handle: "demo", views: 100, likes: 40, createdAt: "2026-12-01" },
  quotes: [{ id: id(2), delay: 10, quotedId: root }],
  checks: { [id(2)]: { parentCheck: "provider" } },
  capturedAt: "2026-12-21T22:00:00.000Z",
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
  assert.deepEqual(extended.checks, base.checks);
  const check = { parentCheck: "direct", bioChecked: false };
  const verified = extendReplay(base, { ...more, checks: { [id(1)]: check, [id(2)]: check } });
  assert.equal(verified.checks[id(1)], check);
  assert.equal(verified.checks[id(2)].parentCheck, "provider");
  assert.equal(base.checks[id(1)], undefined);
  assert.equal(base.quotes.length, 1);
  assert.throws(() => extendReplay(base, { ...more, launch: { id: root, handle: "other" } }), /author/);
  assert.throws(() => extendReplay(base, { ...more, quotes: [{ quotedId: id(1) }] }), /another/);
});

function libraryHelpers(items) {
  const source = readFileSync(new URL("../site/playground.js", import.meta.url), "utf8");
  return vm.runInNewContext(source.split("host.addEventListener(")[0] + "\n({ stats, periodLabel, replayLabel })", {
    launchQuotes, repostMix,
    document: { getElementById: (key) => key === "catalog"
      ? { textContent: JSON.stringify(items) }
      : { cloneNode: () => ({}) } },
    location: { hash: "" }, enrichReplay: () => {},
  });
}

test("the library reports the available dates in the selected month, in UTC", () => {
  const { periodLabel } = libraryHelpers([
    { launch: { createdAt: "2026-12-21T23:59:59Z" } },
    { launch: { createdAt: "2026-11-30T23:59:59Z" } },
    base,
  ]);
  assert.match(periodLabel("December"), /^Dec 1\s*–\s*21, 2026$/);
  assert.equal(periodLabel("November"), "Nov 30, 2026");
  assert.equal(periodLabel("October"), "October");
});

test("labels say First only for a full 25 and All only when X reports nothing more", () => {
  const { replayLabel } = libraryHelpers([base]);
  const item = (n, m, quoteCount, reposts = m) => ({
    launch: { id: root, handle: "maker", quoteCount }, reposts,
    quotes: Array.from({ length: n }, (_, i) => ({ id: String(BigInt(root) + (BigInt(i + 1) << 22n)), handle: "q" + i })),
    reposters: Array.from({ length: m }, (_, i) => ({ handle: "r" + i, name: "R" })),
  });
  assert.equal(replayLabel(item(25, 0, 900)), "First 25 quotes");
  assert.equal(replayLabel(item(10, 15, 10, 40)), "First 10 quotes + 15 reposts");
  assert.equal(replayLabel(item(12, 6, 12)), "All 12 quotes + 6 reposts");
  assert.equal(replayLabel(item(12, 6, 14)), "12 quotes + 6 reposts");
  assert.equal(replayLabel(item(12, 6, 12, 9)), "12 quotes + 6 reposts");
  assert.equal(replayLabel(item(1, 0, 1)), "1 quote");
  assert.equal(replayLabel(item(0, 3, 0)), "All 3 reposts");
  assert.equal(replayLabel(item(0, 25, 0, 40)), "25 reposts");
  assert.equal(replayLabel(item(0, 0, 0)), "");
});

test("returning to the breakdown after extending a replay keeps the original benchmarks", () => {
  const { stats } = libraryHelpers([base, { capturedAt: base.capturedAt, launch: { ...base.launch, id: id(3), likes: 30 } }]);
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
