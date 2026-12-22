// Pass a downloaded copy of https://kuchi.kalarislabs.com/videos.json.
// The archive supplies aggregate counts. No creator identities are inferred.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compare } from "../lib/compare.mjs";
const cli = fileURLToPath(new URL("../bin/launchreplay.mjs", import.meta.url));
const archive = JSON.parse(readFileSync(process.argv[2], "utf8"));
const output = resolve(process.argv[3] || "reports/bench");
mkdirSync(output, { recursive: true });
const ids = [89, 35, 56, 32, 30, 91, 58, 11, 10, 9, 60, 7, 23, 13, 87, 75, 17, 15, 16, 40];
const coverage = [];
const synthetic = [];
for (const id of ids) {
  const row = archive.find((item) => item.id === id);
  assert.ok(row, "missing archive row " + id);
  const [, handle, postId] = row.source.match(/^https:\/\/x.com\/(\w+)\/status\/(\d+)$/);
  const launch = {
    id: postId,
    name: handle,
    handle,
    body: row.quote || row.title,
    title: row.title,
    createdAt: row.date,
    quoteCount: row.quotes,
    views: row.impressions,
    likes: row.likes,
  };
  const file = resolve(output, id + ".json");
  const out = resolve(output, id + ".html");
  writeFileSync(file, JSON.stringify({ launch, quotes: [] }), { flag: "wx" });
  execFileSync(process.execPath, [cli, "analyze", file, "--out", out]);
  const raw = readFileSync(out, "utf8");
  const data = JSON.parse(raw.split('id="source">')[1].split("</script>")[0]);
  assert.deepEqual(data, { launch, quotes: [], demo: false });
  assert.ok(!raw.includes('src="http'));
  // Separate workload with synthetic names, delays and metrics at the archived volume.
  const quotes = Array.from({ length: row.quotes }, (_, i) => ({
    id: String(id * 10000 + i),
    quotedId: postId,
    handle: "mock_" + i,
    name: "Synthetic " + i,
    body: "Stress fixture",
    delay: Math.floor((i * i * 3600) / row.quotes),
    likes: i % 30,
    views: i % 950,
    followers: i,
  }));
  synthetic.push({ launch, quotes });
  coverage.push({
    title: row.title,
    source: row.source,
    asOf: row.snapshotDate,
    count: row.quotes,
    views: row.impressions,
    likes: row.likes,
  });
}
assert.equal(new Set(coverage.map((r) => r.source)).size, 20);
assert.equal(compare(synthetic)[0].launches, 20);
for (const [i, data] of synthetic.entries()) {
  const file = resolve(output, ids[i] + ".stress.json");
  const out = resolve(output, ids[i] + ".stress.html");
  writeFileSync(
    file,
    JSON.stringify({
      demo: true,
      ...data,
      launch: {
        ...data.launch,
        title: "Synthetic volume test",
        body: "Generated for QA",
        handle: "mock",
        name: "Mock",
      },
    }),
    { flag: "wx" },
  );
  execFileSync(process.execPath, [cli, "analyze", file, "--out", out]);
  const json = JSON.parse(readFileSync(out, "utf8").split('id="source">')[1].split("</script>")[0]);
  assert.equal(json.quotes.length, data.quotes.length);
}
writeFileSync(resolve(output, "coverage.json"), JSON.stringify(coverage, null, 2));
console.log(
  "PASS",
  coverage.length,
  "archived X launches +",
  synthetic.length,
  "separate volume tests with",
  coverage.reduce((s, r) => s + r.count, 0),
  "synthetic quote rows",
);
