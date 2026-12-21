import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { catalog } from "../site/catalog.mjs";
import { playground } from "../lib/report.mjs";
import { normalize } from "../lib/normalize.mjs";

const html = playground(catalog);
const items = JSON.parse(html.split('id="catalog">')[1].split("</script>")[0]);
const program = html.split("<script>")[1].split("</script>")[0];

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
    else assert.equal(item.via, "gridd");
  }
  new vm.Script(program);
  assert.doesNotMatch(html, /<script[^>]+src=|XMLHttpRequest/);
  assert.equal(program.match(/fetch\(/g).length, 1);
  assert.match(html, /connect-src https:\/\/api\.fxtwitter\.com;/);
});

test("replays use attributed, deduplicated quotes and real profile image URLs", () => {
  const replays = items.filter((s) => s.quotes.length);
  assert.ok(replays.length >= 14);
  for (const item of replays) {
    assert.deepEqual(normalize(item, { allowMissingFollowers: true }).quotes, item.quotes);
    assert.ok(item.quotes.length > 0);
    for (const q of item.quotes) {
      assert.equal(q.quotedId, item.launch.id);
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
