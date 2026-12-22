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

test("December additions keep first-party funding labels and original post metadata in the build", () => {
  const december = items.filter(s => s.launch.createdAt.startsWith("2026-12"));
  assert.ok(december.length >= 496);
  const funding = december.filter(s => s.funding);
  assert.ok(funding.length >= 73);
  assert.equal(new Set(funding.map(s => s.launch.name.toLowerCase())).size, funding.length);
  for (const { launch, via, capturedAt, avatars } of funding) {
    assert.equal(via, "fx");
    assert.ok(launch.body && capturedAt > launch.createdAt && avatars[launch.handle]);
  }
  assert.equal(funding.find(s => s.launch.handle === "desertantlabs").launch.title, "Desert Ant Labs · €21M seed");
  assert.match(funding.find(s => s.launch.handle === "encoredotdev").launch.title, /€10M raised to date/);
  assert.ok(!funding.some(s => s.launch.handle === "physical_int"));
});

test("reviewed OpenAI affiliations are scoped to company, author and source evidence", () => {
  for (const id of ["2132557293476823050", "2104986027953930613"]) {
    const item = items.find((s) => s.launch.id === id);
    assert.equal(organizationFor(item.launch), "OpenAI");
  }
  // These observed authors can fall outside the first 25 as earlier quotes surface.
  for (const [handle, name, label] of [
    ["OpenAIDevs", "OpenAI Developers", "Official account"],
    ["annietma", "Annie Ma", "Team"],
    ["gdb", "Greg Brockman", "President & co-founder"],
    ["steipete", "Peter Steinberger", "Team"],
    ["BorisMPower", "Boris Power", "Research"],
    ["sama", "Sam Altman", "CEO & co-founder"],
  ]) {
    const proof = reviewedConnection("OpenAI", handle, name);
    assert.equal(proof.label, label);
    assert.match(proof.url, /^https:\/\//);
    assert.equal(reviewedConnection("another", handle, name), undefined);
    assert.equal(reviewedConnection("OpenAI", "unrelated", name), undefined);
    if (label !== "Official account")
      assert.equal(reviewedConnection("OpenAI", handle, "unrelated"), undefined);
  }
});

test("LaunchReplay library keeps its branded title and existing saved data namespace", () => {
  assert.match(html, /<title>LaunchReplay — Launch library<\/title>/);
  assert.match(program, /"first15:"/);
  assert.ok(program.includes("https://github.com/ethan-ab/launchreplay"));
  assert.ok(program.includes("/blob/main/docs/cli.md#fetch-from-x"));
  assert.ok(program.includes("ethan-ab/launchreplay/tar.gz/refs/heads/main launchreplay analyze"));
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
    if (item.capturedAt) {
      assert.equal(snapshot, item.capturedAt.slice(0, 10));
      assert.ok(item.capturedAt > launch.createdAt);
      for (const n of [launch.views, launch.likes, launch.quoteCount, item.reposts, item.replies, item.bookmarks])
        assert.ok(Number.isSafeInteger(n) && n >= 0, "Incomplete refresh for " + launch.id);
    } else if (snapshot) {
      assert.match(snapshot, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(snapshot >= date.slice(0, 10));
    }
    for (const n of [launch.quoteCount, launch.likes, item.reposts, item.replies, item.bookmarks].filter(
      (n) => n != null,
    ))
      assert.ok(Number.isSafeInteger(n) && n >= 0);
    if (slug) assert.equal(poster, "https://kuchi-media.kalarislabs.com/previews/" + slug + ".jpg");
    else if (poster) assert.match(poster, /^https:\/\/pbs\.twimg\.com\//);
    else assert.ok(launch.body || (item.via === "gridd" && launch.title));
  }
  // Removed posts keep their last counts, but almost every launch needs a dated refresh.
  assert.ok(items.filter((s) => s.capturedAt).length / items.length > 0.95);
  new vm.Script(program);
  assert.doesNotMatch(html, /<script[^>]+src=|XMLHttpRequest/);
  assert.equal(program.match(/fetch\(/g).length, 1);
  assert.match(html, /connect-src https:\/\/api\.fxtwitter\.com;/);
});

test("new catalog rows cannot silently omit a preview, including Gridd imports", () => {
  const { poster, video, ...sample } = catalog.find((item) => item.via === "gridd" && item.video);
  const row = { ...sample, preview: undefined, seconds: undefined, launch: { ...sample.launch, body: "" } };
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

// Exercise the inlined media validator and player together, stopping before the router starts.
const playerScript = new vm.Script(
  program.split("host.addEventListener(")[0] + "\n({ launchMedia, setupPlayer, thumbnail })",
);
function playerUI(elements, options = {}) {
  const host = { cloneNode: () => ({}), querySelector: (selector) => elements[selector] ?? null };
  return playerScript.runInNewContext({
    document: { getElementById: (id) => id === "catalog" ? { textContent: "[]" } : host },
    location: { hash: "" },
    AbortController, setTimeout, clearTimeout,
    ...options,
  });
}

test("cards use posters and only GIFs autoplay on the breakdown, respecting reduced motion", () => {
  const player = { plays: 0, async play() { this.plays++; } };
  const toggle = {};
  let reduced = true;
  const { launchMedia, setupPlayer, thumbnail } = playerUI(
    { ".launchVideo": player, ".gifToggle": toggle },
    { matchMedia: () => ({ matches: reduced }) },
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
  const photo = launchMedia({ ...item, video: null }, url);
  assert.match(photo, /<a class="watch"/);
  assert.doesNotMatch(photo, /lookupVideo/);
  assert.match(launchMedia({ ...item, video: null, seconds: 12 }, url), /lookupVideo/);
  assert.match(launchMedia({ launch: item.launch }, url), /lookupVideo/);
  assert.match(thumbnail({ launch: { handle: "demo", body: "<img onerror=bad>" } }), /&lt;img onerror=bad&gt;/);
});

const launch = { id: "2134967586010054736", handle: "demo", title: "Test" };
const original = "https://x.com/demo/status/" + launch.id;
const poster = "https://pbs.twimg.com/amplify_video_thumb/123/img/demo.jpg";
const video = "https://video.twimg.com/amplify_video/123/vid/avc1/1280x720/demo.mp4?tag=29";
const clip = { type: "video", thumbnail_url: poster, url: video };
const tweet = { id: launch.id, media: { videos: [clip] } };
const response = (tweet) => ({ ok: true, json: async () => ({ tweet }) });

test("Kuchi launches can play X clips while retaining their original poster and archive link", () => {
  const archived = catalog.find((item) => item.slug);
  const page = playground([{ ...archived, video }]);
  const [item] = JSON.parse(page.split('id="catalog">')[1].split("</script>")[0]);
  const url = "https://kuchi.kalarislabs.com/videos/" + item.slug;
  const player = {};
  const { launchMedia, setupPlayer } = playerUI({ ".launchVideo": player });
  const markup = launchMedia(item, url);
  assert.ok(markup.includes('poster="' + archived.poster + '"'));
  assert.ok(markup.includes('src="' + video + '"'));
  setupPlayer(item, url);
  player.onerror();
  assert.ok(player.outerHTML.includes(url));
  assert.match(player.outerHTML, /lookupVideo/);
});

function missingPlayer(fetch, dialog = null) {
  const item = { launch, poster };
  const preview = {};
  const player = {};
  const location = { hash: "#launch/" + launch.id };
  const window = new EventTarget();
  const button = {
    isConnected: true,
    closest: (selector) => selector === ".mediaPreview" ? preview : dialog,
  };
  const elements = {
    ".lookupVideo": button,
    get ".launchVideo"() { return preview.outerHTML?.includes("<video") ? player : null; },
  };
  const { launchMedia, setupPlayer } = playerUI(elements, { fetch, location, window });
  const markup = launchMedia(item, original);
  setupPlayer(item, original);
  return { markup, button, preview, player, location, window };
}

test("a missing clip is looked up only on request, with just the public post ID", async () => {
  const requests = [];
  const { markup, button, preview, player } = missingPlayer(async (url, options) => {
    requests.push({ url, options });
    return response(tweet);
  });
  assert.match(markup, /<button [^>]*lookupVideo/);
  assert.ok(markup.includes(original));
  assert.equal(requests.length, 0);
  const pending = button.onclick();
  assert.equal(button.disabled, true);
  await button.onclick();
  await pending;
  assert.equal(requests.length, 1);
  const [{ url, options }] = requests;
  assert.equal(url, "https://api.fxtwitter.com/status/" + launch.id);
  assert.equal(options.credentials, "omit");
  assert.equal(options.referrerPolicy, "no-referrer");
  assert.equal(options.redirect, "error");
  assert.match(preview.outerHTML, /<video .* controls /);
  assert.ok(preview.outerHTML.includes('src="' + video + '"'));
  player.onerror();
  assert.ok(player.outerHTML.includes(original));
  assert.doesNotMatch(player.outerHTML, /<video|lookupVideo/);
});

test("unavailable, mismatched and untrusted clips leave a usable original post link", async () => {
  const unsafe = { ...clip, url: video.replace(".com", ".com.evil") };
  for (const fetch of [
    async () => { throw Error("offline"); },
    async () => ({ ...response(tweet), ok: false, status: 429 }),
    async () => response({ ...tweet, id: "2134967586010054737" }),
    async () => response({ id: launch.id, quote: tweet }),
    async () => response({ id: launch.id, media: { videos: [unsafe] } }),
  ]) {
    const { markup, button, preview } = missingPlayer(fetch);
    await button.onclick();
    assert.ok(markup.includes('href="' + original + '"'));
    assert.equal(preview.outerHTML, undefined);
    assert.match(button.outerHTML, /role="status".*unavailable/);
    assert.doesNotMatch(button.outerHTML, /<video|lookupVideo|\.evil/);
  }
});

test("a late lookup cannot overwrite a different launch or a detached player", async () => {
  for (const navigate of [
    ({ location, window }) => {
      location.hash = "#library";
      window.dispatchEvent(new Event("hashchange"));
    },
    ({ button }) => { button.isConnected = false; },
    ({ dialog }) => {
      dialog.open = false;
      dialog.dispatchEvent(new Event("close"));
    },
  ]) {
    const dialog = Object.assign(new EventTarget(), { open: true });
    const { promise, resolve } = Promise.withResolvers();
    let signal;
    const view = missingPlayer((url, options) => {
      signal = options.signal;
      return promise;
    }, dialog);
    const pending = view.button.onclick();
    navigate({ ...view, dialog });
    if (view.button.isConnected) assert.equal(signal.aborted, true);
    resolve(response(tweet));
    await pending;
    assert.equal(view.preview.outerHTML, undefined);
    assert.equal(view.button.outerHTML, undefined);
  }
});

const samples = JSON.parse(readFileSync(new URL("../site/samples.json", import.meta.url), "utf8"));
const early = JSON.parse(readFileSync(new URL("../site/early.json", import.meta.url), "utf8"));

test("Claude widgets replay starts with verified launch-minute quotes instead of a two-day gap", () => {
  const { launch, quotes, checks } = items.find((item) => item.launch.id === "2132534213522149429");
  assert.ok(launch.quoteCount >= 4220);
  assert.equal(quotes.length, 25);
  assert.equal(quotes[0].id, "2132534276688105889");
  assert.equal(quotes[0].delay, 15);
  assert.ok(quotes.every((q) => q.delay < 120 && checks[q.id].parentCheck === "search"));
});

test("replays show the earliest 25 distinct authors across archived and sampled quotes", () => {
  const archive = JSON.parse(readFileSync(new URL("../site/launches.json", import.meta.url), "utf8"));
  const archived = new Map(archive.map(({ launch, quotes }) => [launch.id, quotes]));
  for (const { launch, quotes } of items) {
    const candidates = [...(archived.get(launch.id) ?? []), ...(samples[launch.id] ?? []), ...(early[launch.id] ?? [])];
    const earliest = new Map();
    for (const { id, handle } of candidates) {
      const author = handle.toLowerCase();
      if (author === launch.handle.toLowerCase()) continue;
      const snowflake = BigInt(id);
      if (!earliest.has(author) || snowflake < earliest.get(author)) earliest.set(author, snowflake);
    }
    const expected = [...earliest.values()].sort((a, b) => Number(a - b)).slice(0, 25);
    assert.deepEqual(quotes.map((q) => BigInt(q.id)), expected, launch.id);
  }
});

test("replays use attributed, deduplicated quotes and real profile image URLs", () => {
  const replays = items.filter((s) => s.quotes.length);
  assert.ok(replays.length >= 50);
  const postIds = new Set();
  for (const [root, sample] of [...Object.entries(samples), ...Object.entries(early)]) {
    const item = replays.find((s) => s.launch.id === root);
    assert.ok(item && sample.length > 0);
    if (samples[root] === sample) {
      assert.ok(sample.length <= 25);
      assert.equal(new Set(sample.map((q) => q.handle.toLowerCase())).size, sample.length);
    }
    for (const q of sample) {
      if (early[root] === sample) {
        assert.equal(q.parentCheck, "search");
        const dt = (BigInt(q.id) >> 22n) - (BigInt(root) >> 22n);
        assert.ok(dt >= 0n);
      } else assert.ok(["matched", "provider"].includes(q.parentCheck));
      assert.ok(!postIds.has(q.id));
      postIds.add(q.id);
    }
  }
  for (const item of replays) {
    assert.deepEqual(normalize(item, { allowMissingMetrics: true }).quotes, item.quotes);
    assert.ok(item.quotes.length > 0 && item.quotes.length <= 25);
    const handles = item.quotes.map((q) => q.handle.toLowerCase());
    assert.equal(new Set(handles).size, handles.length);
    assert.ok(!handles.includes(item.launch.handle.toLowerCase()));
    for (const q of item.quotes) {
      assert.equal(q.quotedId, item.launch.id);
      const sample = early[item.launch.id]?.find((row) => row.id === q.id)
        || samples[item.launch.id]?.find((row) => row.id === q.id);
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
  matched.views = null;
  provider.likes = null;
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
  const ui = readFileSync(new URL("../site/playground.js", import.meta.url), "utf8");
  // How each quote was checked stays in the data. The interface shows the quotes.
  assert.doesNotMatch(app + ui, /AnyAPI|GetXAPI|checked via|may be missing<|illustrative|Earlier activity unknown/);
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

test("replay labels count quotes and reposts instead of minutes", () => {
  const source = readFileSync(new URL("../site/playground.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /25 ?m\b|25 minutes/i);
});
