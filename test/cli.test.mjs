import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { render } from "../lib/report.mjs";
import vm from "node:vm";
const cli = fileURLToPath(new URL("../bin/launchreplay.mjs", import.meta.url));
function sandbox(t) {
  const cwd = mkdtempSync(join(tmpdir(), "launchreplay-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return {
    run: (...args) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8", env: {} }),
    read: (path) => readFileSync(join(cwd, path), "utf8"),
    write: (path, data) => writeFileSync(join(cwd, path), JSON.stringify(data)),
    cwd,
  };
}
const launch = { id: "123", handle: "company", name: "A", body: "Hello" };
const quote = {
  id: "124",
  handle: "author",
  name: "B",
  body: "Hello",
  delay: 40000,
  views: 0,
  likes: 0,
  followers: 0,
};
const payload = (html) => JSON.parse(html.split('id="source">')[1].split("</script>")[0]);
test("demo and normalized JSON roundtrip offline and refuse unintended replacement", (t) => {
  const { run, read } = sandbox(t);
  assert.equal(run("demo", "--out", "release/demo.html", "--json-out", "clean.json").status, 0);
  const raw = JSON.parse(read("clean.json"));
  assert.equal(raw.quotes.length, 18);
  assert.ok(raw.demo);
  assert.deepEqual(payload(read("release/demo.html")), raw);
  assert.equal(run("analyze", "clean.json", "--out", "second.html").status, 0);
  assert.equal(read("second.html"), read("release/demo.html"));
  assert.match(run("demo", "--out", "second.html").stderr, /already exists/);
  assert.equal(run("analyze", "clean.json", "--force", "--json-out", "clean.json").status, 1);
});
test("input is inert JSON, scripts compile and unknown fields stay out", () => {
  const body = '</script><script>window.injected=true</script> \u2028 & "$&';
  const html = render({
    launch: { ...launch, body },
    quotes: [{ ...quote, name: body }],
    private: "DO-NOT-EXPORT",
  });
  assert.ok(!html.includes("DO-NOT-EXPORT"));
  assert.equal((html.match(/<script/g) || []).length, 2);
  assert.equal(payload(html).quotes[0].name, body);
  assert.equal(payload(html).launch.body, body);
  new vm.Script(html.split("<script>")[1].split("</script>")[0]);
});
test("offline CLI compares distinct launches, posts and brands", (t) => {
  const { run, write } = sandbox(t);
  write("one.json", { launch, quotes: [quote] });
  write("two.json", { launch: { ...launch, id: "456" }, quotes: [{ ...quote, id: "457", delay: 20 }] });
  const r = run("compare", "one.json", "two.json", "one.json");
  assert.equal(r.status, 0);
  const [author] = JSON.parse(r.stdout);
  assert.deepEqual(
    [author.launches, author.brands, author.posts.length, author.medianDelay],
    [2, 1, 2, 20010],
  );
});
test("malformed URLs and unbounded collection fail before X requests", (t) => {
  const { run } = sandbox(t);
  for (const args of [
    ["https://example.com/a/status/123"],
    ["https://x.com/a/status/123", "--max-pages", "51"],
    ["local.json", "--quote-pages"],
    ["https://x.com/a/status/123"],
  ]) {
    const result = run("analyze", ...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Expected|--max-pages|--quote-pages|token required/);
  }
});
test("report with no quotes preserves original aggregate metrics", () => {
  const html = render({ launch: { ...launch, quoteCount: 52, likes: 500, views: 777 }, quotes: [] });
  assert.equal(payload(html).launch.quoteCount, 52);
  assert.equal(payload(html).quotes.length, 0);
});
test("only explicit matching images can be embedded", (t) => {
  const { cwd, write } = sandbox(t);
  write("other.jpg", "unrelated");
  assert.deepEqual(payload(render({ launch, quotes: [] }, cwd)).avatars, {});
  write("company.jpg", "invalid");
  assert.throws(() => render({ launch, quotes: [] }, cwd), /JPEG/);
});
