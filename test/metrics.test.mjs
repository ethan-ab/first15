import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { applyMetrics, readMetrics } from "../scripts/refresh-metrics.mjs";

const tweet = { id: "9", views: 100, likes: 5, quotes: 0, retweets: 2, replies: 1, bookmarks: 7 };
const metrics = { views: 100, likes: 5, quoteCount: 0, reposts: 2, replies: 1, bookmarks: 7 };
const capturedAt = "2026-12-21T22:09:47.446Z";

test("a refresh accepts only the exact post with every metric present, and keeps real zeros", () => {
  assert.deepEqual(readMetrics(tweet, "9"), metrics);
  assert.equal(readMetrics(tweet, "8"), null);
  assert.equal(readMetrics({ ...tweet, bookmarks: undefined }, "9"), null);
  assert.equal(readMetrics({ ...tweet, bookmarks: null }, "9"), null);
  assert.equal(readMetrics(undefined, "9"), null);
});

test("a refresh replaces every count together with the time it was read", () => {
  const row = applyMetrics({ id: "9", title: "Demo", via: "gridd", views: 1 }, { metrics, capturedAt });
  assert.deepEqual(row, { id: "9", title: "Demo", via: "gridd", ...metrics, capturedAt });
  const nested = applyMetrics(
    { launch: { id: "9", title: "Demo", views: 1 }, snapshot: "2026-10-27", bookmarks: null },
    { metrics, capturedAt },
  );
  assert.equal(nested.snapshot, "2026-12-21");
  assert.equal(nested.bookmarks, 7);
  assert.deepEqual(nested.launch, { id: "9", title: "Demo", views: 100, likes: 5, quoteCount: 0 });
});

function helpers(items) {
  const source = readFileSync(new URL("../site/playground.js", import.meta.url), "utf8");
  return vm.runInNewContext(source.split("host.addEventListener(")[0] + "\n({ stats, captureText, rankText })", {
    document: { getElementById: (key) => key === "catalog"
      ? { textContent: JSON.stringify(items) } : { cloneNode: () => ({}) } },
    location: { hash: "" }, enrichReplay: () => {},
  });
}
const item = (id, bookmarks, extra = { capturedAt }) => ({
  launch: { id, views: 10000, likes: 1, createdAt: "2026-12-01T00:00:00.000Z" }, quotes: [], bookmarks, ...extra,
});

test("rankings compare freshly captured counts and leave out undated ones", () => {
  const stale = item("4", 900, {});
  const items = [item("1", 10), item("2", 20), item("3", 30), stale];
  const { stats, rankText } = helpers(items);
  const row = (it) => stats(it).find((r) => r.label === "Bookmarks");
  assert.deepEqual([row(items[2]).rank, row(items[2]).count, row(items[2]).median], [1, 3, 15]);
  assert.equal(row(stale).median, 20);
  assert.equal(rankText(items[2], row(items[2])), "#1 of 3 by bookmarks per view in the three-month sample.");
  assert.match(rankText(stale, row(stale)), /^Not ranked/);
});

test("the page states a capture date only when one was recorded", () => {
  const { captureText } = helpers([item("1", 1)]);
  assert.match(captureText({ capturedAt, snapshot: "2026-12-21" }), /FxTwitter.*captured Dec 21, 2026/);
  assert.match(captureText({ snapshot: "2026-10-27" }), /captured Oct 27, 2026/);
  assert.match(captureText({}), /capture date unknown/);
});
