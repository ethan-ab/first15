import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { catalog } from "../site/catalog.mjs";
import { playground } from "../lib/report.mjs";
import { normalize } from "../lib/normalize.mjs";
import { organizationFor, reviewedConnection } from "../site/verify.mjs";

const html = playground(catalog);
const items = JSON.parse(html.split('id="catalog">')[1].split("</script>")[0]);
const program = html.split("<script>")[1].split("</script>")[0];

test("reviewed OpenAI affiliations are scoped to company, author and source evidence", () => {
  for (const [id, expected] of [
    ["2132557293476823050", ["OpenAIDevs", "annietma", "gdb", "steipete"]],
    ["2104986027953930613", ["BorisMPower", "sama"]],
  ]) {
    const item = items.find((s) => s.launch.id === id);
    const company = organizationFor(item.launch);
    assert.equal(company, "OpenAI");
    const found = [];
    for (const quote of item.quotes) {
      const proof = reviewedConnection(company, quote.handle, quote.name);
      if (!proof) continue;
      assert.match(proof.url, /^https:\/\//);
      assert.equal(reviewedConnection("another", quote.handle, quote.name), undefined);
      assert.equal(reviewedConnection(company, "unrelated", quote.name), undefined);
      found.push(quote.handle);
    }
    assert.deepEqual(found.sort(), expected);
  }
});

test("LaunchReplay library keeps its branded title and existing saved data namespace", () => {
  assert.match(html, /<title>LaunchReplay — Launch library<\/title>/);
  assert.match(program, /"first15:"/);
});

test("the library contains distinct, source-linked launches with dated metrics and original media", () => {
  const recent = items.filter(
    (s) => s.launch.createdAt >= "2026-09-21" && s.launch.createdAt.slice(0, 10) <= "2026-12-21",
  );
  assert.ok(recent.length > 2000);
  for (const month of ["09", "10", "11", "12"])
    assert.ok(recent.some((s) => s.launch.createdAt.startsWith("2026-" + month)));
  assert.equal(new Set(items.map((r) => r.launch.id)).size, items.length);
  assert.ok(new Set(recent.map((r) => r.launch.title)).size > 2000);
  for (const item of items) {
    const { launch, snapshot, poster, slug, take, seconds } = item;
    assert.ok(!item.demo && launch.views > 0 && launch.title);
    if (!item.via) assert.ok(take.length > 60 && seconds > 0);
    else assert.ok(["gridd", "animatiq", "doomers", "fx"].includes(item.via));
    const date = new Date(Number(BigInt(launch.id) >> 22n) + 1288834974657).toISOString();
    assert.equal(date.slice(0, 19), launch.createdAt.slice(0, 19));
    assert.match(snapshot, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(snapshot >= date.slice(0, 10));
    for (const n of [launch.quoteCount, launch.likes, item.reposts, item.replies, item.bookmarks].filter(
      (n) => n != null,
    ))
      assert.ok(Number.isSafeInteger(n) && n >= 0);
    if (slug) assert.equal(poster, "https://kuchi-media.kalarislabs.com/previews/" + slug + ".jpg");
    else if (poster) assert.match(poster, /^https:\/\/pbs\.twimg\.com\//);
    else assert.ok(launch.body || (item.via === "gridd" && launch.title));
  }
  new vm.Script(program);
  assert.doesNotMatch(html, /<script[^>]+src=|XMLHttpRequest/);
  assert.equal(program.match(/fetch\(/g).length, 1);
  assert.match(html, /connect-src https:\/\/api\.fxtwitter\.com;/);
});

test("new catalog rows cannot silently omit a preview, including Gridd imports", () => {
  const { poster, video, ...row } = catalog.find((item) => item.via === "gridd" && item.video);
  assert.throws(() => playground([row]), /Missing or invalid preview/);
  assert.throws(() => playground([{ ...row, poster: null }]), /Missing or invalid preview/);
  assert.throws(() => playground([{ ...row, poster: null, seconds: 12 }]), /Missing or invalid preview/);
  assert.throws(() => playground([{ ...row, poster: "https://pbs.twimg.com/tweet_video_thumb/demo.jpg" }]), /Missing GIF/);
  assert.throws(() => playground([{ ...row, poster: ["https://pbs.twimg.com/media/demo.jpg"] }]), /invalid preview/);
  const text = { ...row, via: "fx", seconds: undefined, poster: null, launch: { ...row.launch, body: "A text announcement" } };
  assert.match(playground([text]), /A text announcement/);
});

test("the launch player only accepts X MP4s with a poster", () => {
  const liquid = items.find((item) => item.launch.id === "2120947649994228088");
  assert.equal(liquid.poster, "https://pbs.twimg.com/tweet_video_thumb/HW8cc2bb0AAFL9U.jpg");
  assert.equal(liquid.video, "https://video.twimg.com/tweet_video/HW8cc2bb0AAFL9U.mp4");
  assert.match(html, /media-src https:\/\/video\.twimg\.com;/);
  for (const video of [
    "https://video.twimg.com.example.org/tweet_video/demo.mp4",
    "http://video.twimg.com/tweet_video/demo.mp4",
    'https://video.twimg.com/tweet_video/demo.mp4" onplay="bad()',
    "https://video.twimg.com/tweet_video/demo.mp4?tag=1&extra=2",
    [liquid.video],
  ]) assert.throws(() => playground([{ ...liquid, video }]), /Expected an X video/);
  assert.throws(() => playground([{ ...liquid, poster: undefined }]), /Expected an X video/);
});

test("cards use posters and only GIFs autoplay on the breakdown, respecting reduced motion", () => {
  const source = readFileSync(new URL("../site/playground.js", import.meta.url), "utf8");
  const player = { plays: 0, async play() { this.plays++; } };
  const toggle = {};
  const host = {
    cloneNode: () => ({}),
    querySelector: (selector) => selector === ".launchVideo" ? player : toggle,
  };
  let reduced = true;
  const { launchMedia, setupPlayer, thumbnail } = vm.runInNewContext(
    source.split("host.addEventListener(")[0] + "\n({ launchMedia, setupPlayer, thumbnail })",
    {
      document: { getElementById: (id) => id === "catalog" ? { textContent: "[]" } : host },
      location: { hash: "" },
      enrichReplay: () => {},
      matchMedia: () => ({ matches: reduced }),
    },
  );
  const url = "https://x.com/demo/status/100";
  const item = {
    launch: { handle: "demo", title: "Test" },
    poster: "https://pbs.twimg.com/media/demo.jpg",
    video: "https://video.twimg.com/tweet_video/demo.mp4",
  };
  assert.doesNotMatch(thumbnail(item), /<video/);
  assert.match(launchMedia(item, url), /<video .*playsinline.*muted loop/);
  setupPlayer(item, url);
  assert.equal(player.plays, 0);
  reduced = false;
  setupPlayer(item, url);
  assert.equal(player.plays, 1);
  player.onerror();
  assert.ok(toggle.outerHTML.includes(url) && toggle.outerHTML.includes(item.poster));
  assert.doesNotMatch(toggle.outerHTML, /<video/);
  item.video = "https://video.twimg.com/amplify_video/123/vid/1280x720/demo.mp4";
  assert.match(launchMedia(item, url), /<video .* controls /);
  assert.doesNotMatch(launchMedia(item, url), /muted|loop|autoplay/);
  assert.match(launchMedia({ ...item, video: null }, url), /<a class="watch"/);
  assert.match(thumbnail({ launch: { handle: "demo", body: "<img onerror=bad>" } }), /&lt;img onerror=bad&gt;/);
});

test("replays use attributed, deduplicated quotes and real profile image URLs", () => {
  const samples = JSON.parse(readFileSync(new URL("../site/samples.json", import.meta.url), "utf8"));
  const replays = items.filter((s) => s.quotes.length);
  assert.ok(replays.length >= 50);
  const postIds = new Set();
  for (const [root, sample] of Object.entries(samples)) {
    const item = replays.find((s) => s.launch.id === root);
    assert.ok(item && sample.length > 0 && sample.length <= 25);
    assert.equal(new Set(sample.map((q) => q.handle.toLowerCase())).size, sample.length);
    for (const q of sample) {
      assert.ok(["matched", "provider"].includes(q.parentCheck));
      assert.ok(item.quotes.some((row) => row.id === q.id));
      assert.ok(!postIds.has(q.id));
      postIds.add(q.id);
    }
  }
  for (const item of replays) {
    assert.deepEqual(normalize(item, { allowMissingFollowers: true }).quotes, item.quotes);
    assert.ok(item.quotes.length > 0);
    for (const q of item.quotes) {
      assert.equal(q.quotedId, item.launch.id);
      const sample = samples[item.launch.id]?.find((row) => row.id === q.id);
      assert.equal(item.checks[q.id]?.parentCheck, sample?.parentCheck);
      if (item.avatars[q.handle])
        assert.match(item.avatars[q.handle], /^https:\/\/pbs\.twimg\.com\/profile_images\//);
      if (item.checks[q.id]) {
        const delay = Number((BigInt(q.id) >> 22n) - (BigInt(item.launch.id) >> 22n)) / 1000;
        assert.ok(Math.abs(delay - q.delay) < 1);
        const disclosure = item.checks[q.id].disclosure;
        if (disclosure) assert.ok(disclosure.evidence && ["Profile", "Quote"].includes(disclosure.source));
      }
    }
  }
});

test("quote provenance survives mixed samples independently of profile or affiliation data", () => {
  const item = items.find((s) => s.quotes.length >= 3);
  const quotes = item.quotes.slice(0, 3).map((q) => ({ ...q, followers: null }));
  const [matched, provider, legacy] = quotes;
  const checks = {
    [matched.id]: { parentCheck: "matched", bioChecked: false },
    [provider.id]: { parentCheck: "provider", bioChecked: true },
  };
  const input = { ...item, quotes, checks, avatars: {} };
  const page = playground([input]);
  const [output] = JSON.parse(page.split('id="catalog">')[1].split("</script>")[0]);
  assert.deepEqual(output.checks, checks);
  assert.deepEqual(output.avatars, {});
  assert.deepEqual(output.quotes, quotes);

  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const source = vm.runInNewContext(app + "\nquoteSource");
  assert.match(source(output.checks[matched.id].parentCheck), /matched via FxTwitter/);
  assert.equal(source(output.checks[provider.id].parentCheck), "AnyAPI only");
  assert.equal(source(output.checks[legacy.id]?.parentCheck), "");
  checks[provider.id].parentCheck = "verified";
  assert.throws(() => playground([input]), /Invalid quote parent check/);
});

test("catalog escapes script delimiters and ignores extra fields", () => {
  const page = playground([
    {
      ...catalog[0],
      launch: { ...catalog[0].launch, title: "</script><script>unexpected()" },
      extra: "not-published",
    },
  ]);
  assert.doesNotMatch(page, /not-published|<script>unexpected/);
  assert.throws(() => playground([{ ...catalog[0], demo: true }]));
  assert.throws(() => playground([{ ...catalog[0], poster: "https://other.invalid/a.jpg" }]));
  assert.throws(() =>
    playground([
      {
        ...catalog[0],
        avatars: {
          [catalog[0].launch.handle]: 'https://pbs.twimg.com/profile_images/foo.jpg" onload="bad()',
        },
      },
    ]),
  );
});
