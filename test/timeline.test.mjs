import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { catalog } from "../site/catalog.mjs";
import { launchQuotes, earlyQuotes } from "../lib/post-time.mjs";
import { libraryReport } from "../site/verify.mjs";
import { repostMix, revealedReposts } from "../lib/reposts.mjs";

const replayClock = vm.runInNewContext(
  readFileSync(new URL("../app.js", import.meta.url), "utf8") + "\nreplayClock",
);

test("every launch reaches each recorded second at all playback speeds", () => {
  for (const item of catalog) {
    const { launch, quotes } = item;
    const { count } = repostMix(item);
    const plan = replayClock(quotes, count);
    const origin = BigInt(launch.id) >> 22n;
    const expected = [...new Set(quotes.map(q => Number(((BigInt(q.id) >> 22n) - origin) / 1000n)))];
    assert.equal(plan.end, expected.at(-1) ?? 0, launch.id);
    assert.ok(plan.frames <= 500, launch.id);
    for (const speed of [1, 2, 4]) {
      let frame = 0, index = 0, previous = -1, idle = 0, reposts = 0;
      while (true) {
        const second = plan.secondsAt(frame);
        assert.ok(second >= previous && second <= plan.end, launch.id);
        const visible = revealedReposts(count, frame, 0, plan.frames);
        assert.ok(visible >= reposts && visible <= count, launch.id);
        if (second === expected[index] || visible !== reposts) idle = 0;
        if (second === expected[index]) index++;
        if (index < expected.length) assert.ok(second < expected[index], launch.id);
        assert.ok(idle <= 25, launch.id);
        reposts = visible;
        previous = second;
        if (frame === plan.frames) break;
        const next = plan.advance(frame, speed);
        assert.ok(next > frame && next <= plan.frames, launch.id);
        frame = next;
        idle += speed;
      }
      assert.equal(index, expected.length, launch.id);
      assert.equal(previous, plan.end, launch.id);
      assert.equal(reposts, count, launch.id);
    }
  }
});

test("a replay covers the first 25 creators, however long they took to quote", () => {
  for (const item of catalog) {
    assert.deepEqual(launchQuotes(item), item.quotes, item.launch.id);
    const origin = BigInt(item.launch.id) / 4194304n;
    assert.deepEqual(earlyQuotes(item), item.quotes.filter(q => BigInt(q.id) / 4194304n - origin <= 1500000n));
  }
  const launch = { id: "2133217799464165405" };
  const at = (ms, handle) => ({ handle, id: String(BigInt(launch.id) + (BigInt(ms) << 22n)) });
  const quotes = [at(1500000, "a"), at(1500001, "b"), at(86400000 * 9, "c")];
  assert.deepEqual(launchQuotes({ launch, quotes }), quotes);
  assert.deepEqual(earlyQuotes({ launch, quotes }), [quotes[0]]);
  const batch = ["A", "a", ...Array.from({ length: 28 }, (_, i) => String(i))].map((handle, i) => at((i + 1) * 600000, handle));
  assert.deepEqual(launchQuotes({ launch, quotes: batch }), [batch[0], ...batch.slice(2, 26)]);
});

test("library routes play every sampled quote and fill free spots with reposts", () => {
  for (const item of catalog) {
    const mix = repostMix(item);
    for (const mode of ["replay", "sample"]) {
      const report = libraryReport(item, mode);
      assert.equal(Boolean(report), Boolean(item.quotes.length || mix.count), item.launch.id);
      if (!report) continue;
      assert.deepEqual(report.quotes, item.quotes);
      assert.equal(repostMix(report).count, mix.count);
      // Without a single timed quote there is nothing to play.
      assert.equal(report.snapshotOnly, !item.quotes.length);
    }
  }
  const eleven = catalog.find(s => s.launch.id === "2112550782063247521");
  assert.equal(libraryReport(eleven, "replay").quotes.length, 25);
  assert.equal(libraryReport(eleven, "launch"), null);
});

test("reviewed videos require a direct link before counting a creator", () => {
  const launch = { id: "2133217799464165405" };
  const quotes = [1n, 2n, 3n, 1500000n, 1500001n].map((ms, i) => ({
    handle: ["Ada", "ada", "Ben", "Cal", "Dan"][i],
    id: String(BigInt(launch.id) + (ms << 22n)),
  }));
  const checks = Object.fromEntries(quotes.map(({ id }, i) =>
    [id, { parentCheck: ["provider", "matched", "direct", "search", "provider"][i] }]));
  const item = { launch, quotes, review: { original: true, search: "partial" } };
  assert.deepEqual(launchQuotes(item), []);
  assert.deepEqual(launchQuotes({ ...item, checks }), quotes.slice(1, 4));
});

test("Physical Intelligence and Treg have 25 distinct early quote authors", () => {
  for (const [id, end] of [["2133217799464165405", 885], ["2134967586010054736", 353]]) {
    const item = catalog.find(s => s.launch.id === id);
    const quotes = launchQuotes(item);
    assert.equal(new Set(quotes.map(q => q.handle.toLowerCase())).size, 25);
    assert.ok(quotes.every(q => q.delay <= end && ["matched", "search"].includes(item.checks[q.id].parentCheck)));
  }
});

test("a long gap can be crossed in a single step or 1.2 seconds", () => {
  const quotes = [116, 62037, 164544].map(delay => ({ delay }));
  const plan = replayClock(quotes);
  const cursor = 37 * 3600 + 2 * 60 + 12;
  assert.equal(plan.adjacent(cursor, -1), 62037);
  assert.equal(plan.adjacent(cursor, 1), 164544);
  assert.equal(plan.frameAt(164544) - plan.frameAt(62037), 24);
  let frame = plan.frameAt(cursor);
  while (frame < plan.frames) frame = plan.advance(frame, 4);
  assert.equal(plan.secondsAt(frame), 164544);
});

test("stepping handles ties, single-quote launches and resumed playback", () => {
  const plan = replayClock([52, 52, 84, 84, 113].map(delay => ({ delay })));
  assert.equal(plan.adjacent(52, 1), 84);
  assert.equal(plan.adjacent(84, -1), 52);
  assert.equal(plan.adjacent(113, 1), 113);
  assert.equal(plan.adjacent(0, -1), 0);
  const resumed = plan.advance(plan.frameAt(83), 4);
  assert.equal(plan.secondsAt(resumed), 84);
  const single = replayClock([{ delay: 1260 }]);
  assert.equal(single.secondsAt(0), 0);
  assert.equal(single.secondsAt(single.frames), 1260);
  assert.equal(replayClock([{ delay: 0 }]).frames, 0);
});
