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
  assert.ok(items.length >= 60);
  assert.equal(new Set(items.map((r) => r.launch.id)).size, items.length);
  assert.equal(new Set(items.map((r) => r.take)).size, items.length);
  for (const item of items) {
    const { launch, snapshot, poster, slug, take, seconds } = item;
    assert.ok(!item.demo && take.length > 60 && seconds > 0 && launch.views > 0);
    const date = new Date(Number(BigInt(launch.id) >> 22n) + 1288834974657).toISOString();
    assert.equal(date.slice(0, 19), launch.createdAt.slice(0, 19));
    assert.match(snapshot, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(snapshot >= date.slice(0, 10));
    for (const n of [launch.quoteCount, launch.likes, item.reposts, item.replies, item.bookmarks ?? 0])
      assert.ok(Number.isSafeInteger(n) && n >= 0);
    if (slug) assert.equal(poster, "https://kuchi-media.kalarislabs.com/previews/" + slug + ".jpg");
    else assert.match(poster, /^https:\/\/pbs\.twimg\.com\/amplify_video_thumb\//);
  }
  new vm.Script(program);
  assert.doesNotMatch(html, /<script[^>]+src=|fetch\(|XMLHttpRequest/);
});

test("replays use attributed, deduplicated quotes and real profile image URLs", () => {
  const replays = items.filter((s) => s.quotes.length);
  assert.ok(replays.length);
  for (const item of replays) {
    assert.deepEqual(normalize(item).quotes, item.quotes);
    assert.ok(item.quotes.length <= item.launch.quoteCount);
    for (const q of item.quotes) {
      assert.equal(q.quotedId, item.launch.id);
      assert.match(item.avatars[q.handle], /^https:\/\/pbs\.twimg\.com\/profile_images\//);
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
