import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { catalog } from "../site/catalog.mjs";
import { playground } from "../lib/report.mjs";
import { normalize } from "../lib/normalize.mjs";
test("playground ships five distinct, populated demo snapshots", () => {
  const html = playground(catalog);
  const items = JSON.parse(html.split('id="catalog">')[1].split("</script>")[0]);
  assert.equal(items.length, 5);
  assert.equal(new Set(items.map((r) => r.launch.id)).size, items.length);
  assert.equal(new Set(items.map((r) => r.launch.handle)).size, items.length);
  for (const item of items) {
    assert.ok(item.demo && item.quotes.length);
    assert.deepEqual(normalize(item).quotes, item.quotes);
  }
  new vm.Script(html.split("<script>")[1].split("</script>")[0]);
  assert.doesNotMatch(html, /<script[^>]+src=|fetch\(|XMLHttpRequest/);
});
test("catalog escapes script delimiters and ignores extra fields", () => {
  const html = playground([
    {
      launch: { ...catalog[0].launch, title: "</script><script>unexpected()" },
      quotes: [],
      extra: "not-published",
    },
  ]);
  assert.doesNotMatch(html, /not-published|<script>unexpected/);
});
