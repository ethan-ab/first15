import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, originals } from "../site/catalog.mjs";
import { auditCatalog } from "../site/audit.mjs";

const deepMind = catalog.find((row) => row.launch.id === "2130347348953845824");

test("Google DeepMind's Nano Banana 3 replay uses its own post, logo and early quotes", () => {
  const { launch, quotes, checks, avatars } = deepMind;
  assert.equal(launch.handle, "GoogleDeepMind");
  assert.equal(launch.createdAt, "2026-12-08T17:02:42.587Z");
  assert.equal(originals[launch.id].postedAt, 1796749362);
  assert.match(avatars[launch.handle], /^https:\/\/pbs\.twimg\.com\/profile_images\//);
  assert.equal(quotes.length, 25);
  assert.equal(quotes[0].id, "2130347608573169805");
  assert.equal(quotes[0].delay, 61);
  assert.ok(quotes.every((q) => q.quotedId === launch.id && q.delay < 600 && checks[q.id].parentCheck === "search"));
});

test("every launch and quote agrees with its X ID down to the millisecond before flooring delays", () => {
  const stamp = (id) => 1288834974657 + Number(BigInt(id) / 4194304n);
  const csv = auditCatalog(catalog, originals).trimEnd().split("\r\n");
  assert.equal(csv.length, catalog.length + 1);
  for (const [i, { launch, quotes, avatars }] of catalog.entries()) {
    const start = stamp(launch.id);
    assert.equal(Date.parse(launch.createdAt), start);
    const source = originals[launch.id];
    assert.ok(source?.avatar, "Missing launch image for " + launch.id);
    assert.match(source.avatar, /^https:\/\/(?:pbs\.twimg\.com\/profile_images\/|unavatar\.io\/x\/)/);
    if (source?.postedAt != null) assert.equal(source.postedAt, Math.floor(start / 1000));
    else assert.equal(source.profileOnly, true);
    assert.equal(avatars[launch.handle], source.avatar);
    for (const q of quotes) assert.equal(q.delay, Math.floor((stamp(q.id) - start) / 1000));
    assert.ok(csv[i + 1].includes("/status/" + launch.id + '"'));
    if (!quotes.length) assert.ok(csv[i + 1].endsWith('"No sample"'));
    else if (quotes[0].delay > 1500) assert.ok(csv[i + 1].endsWith('"Earlier activity unknown"'));
  }
});

test("every video has a review and only checked direct quotes, including in the archive", () => {
  const videos = catalog.filter(x => x.video && !x.video.includes("/tweet_video/"));
  assert.ok(videos.length >= 2212);
  for (const item of videos) {
    assert.equal(typeof item.review?.original, "boolean");
    assert.ok(["partial", "earlier", "searched"].includes(item.review.search));
    for (const q of item.quotes) {
      assert.ok(["search", "matched"].includes(item.checks[q.id]?.parentCheck), q.id);
    }
  }
  const item = videos[0];
  for (const review of [undefined, { original: true, search: "pending" }])
    assert.throws(() => auditCatalog([{ ...item, review }], originals), /Missing video review/);
});

test("audit rejects date drift, stale delays, duplicate quotes and crossed launches", () => {
  const item = structuredClone(deepMind);
  const badTime = { [item.launch.id]: { postedAt: 0 } };
  assert.throws(() => auditCatalog([item], badTime), /publication time/);
  const first = item.quotes[0];
  for (const change of [{ delay: 0 }, { quotedId: "2130347878157889653" }]) {
    const quotes = [{ ...first, ...change }];
    assert.throws(() => auditCatalog([{ ...item, quotes }], originals), /mistimed quote/);
  }
  assert.throws(() => auditCatalog([{ ...item, quotes: [first, first] }], originals), /Duplicate/);
  assert.throws(() => auditCatalog([{ ...item, checks: {} }], originals), /Unverified quote/);
});

test("the public audit separates launch-window quotes, later samples and funding announcements", () => {
  const rows = auditCatalog(catalog, originals).trimEnd().split("\r\n").map(row => row.slice(1, -1).split('","'));
  const columns = rows.shift();
  for (const [i, { launch, quotes, checks, funding, verifiedEarly }] of catalog.entries()) {
    const field = name => rows[i][columns.indexOf(name)];
    const early = quotes.filter(q => (BigInt(q.id) >> 22n) - (BigInt(launch.id) >> 22n) <= 1500000n);
    const verified = early.filter(q => ["search", "matched"].includes(checks[q.id]?.parentCheck));
    assert.equal(field("Sampled within 25 minutes"), String(early.length));
    assert.equal(field("Verified within 25 minutes"), String(verified.length));
    assert.equal(field("Later sampled quotes"), String(quotes.length - early.length));
    assert.equal(field("Funding announcement"), funding ? "Yes" : "");
    assert.equal(field("Verified early posts before map limit"), String(verifiedEarly.length));
    assert.equal(field("Verified early authors before map limit"),
      String(new Set(verifiedEarly.map(([, handle]) => handle.toLowerCase())).size));
  }
});
