// Refresh every launch's public metrics by post ID and record when each was read.
//   node scripts/refresh-metrics.mjs reports/metrics.jsonl          fetch (resumable)
//   node scripts/refresh-metrics.mjs reports/metrics.jsonl --apply  write the catalog
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : null);

// Return null unless the response is this exact post with every metric present.
export function readMetrics(tweet, id) {
  if (tweet?.id !== id) return null;
  const metrics = {
    views: count(tweet.views),
    likes: count(tweet.likes),
    quoteCount: count(tweet.quotes),
    reposts: count(tweet.reposts ?? tweet.retweets),
    replies: count(tweet.replies),
    bookmarks: count(tweet.bookmarks),
  };
  return metrics.views && Object.values(metrics).every((n) => n != null) ? metrics : null;
}

export function applyMetrics(row, { metrics, capturedAt }) {
  if (!row.launch) return { ...row, ...metrics, capturedAt };
  const { views, likes, quoteCount, ...actions } = metrics;
  return {
    ...row, ...actions, capturedAt, snapshot: capturedAt.slice(0, 10),
    launch: { ...row.launch, views, likes, quoteCount },
  };
}

export function readCache(file) {
  const rows = new Map();
  if (!existsSync(file)) return rows;
  for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
    const row = JSON.parse(line);
    if (row.metrics || !rows.get(row.id)?.metrics) rows.set(row.id, row);
  }
  return rows;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchPost(id) {
  let error;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await wait(2000 * 2 ** attempt);
    try {
      const response = await fetch("https://api.fxtwitter.com/status/" + id, {
        redirect: "error", signal: AbortSignal.timeout(15000),
      });
      const capturedAt = new Date().toISOString();
      if (response.status === 401 || response.status === 404)
        return { id, capturedAt, error: "HTTP " + response.status };
      if (!response.ok) throw Error("HTTP " + response.status);
      const { tweet } = await response.json();
      const metrics = readMetrics(tweet, id);
      if (!metrics) throw Error("Incomplete metrics");
      return { id, capturedAt, handle: tweet.author?.screen_name, created: tweet.created_timestamp, metrics };
    } catch (failure) {
      error = failure.message;
    }
  }
  return { id, capturedAt: new Date().toISOString(), error };
}

async function main([cacheFile, flag]) {
  if (!cacheFile) throw Error("Pass a cache file.");
  const files = ["launches", "recent"].map((name) => new URL("../site/" + name + ".json", import.meta.url));
  const sources = files.map((file) => readFileSync(file, "utf8"));
  const tables = sources.map((text) => JSON.parse(text));
  const ids = tables.flat().map((row) => row.launch?.id || row.id);
  const cache = readCache(cacheFile);
  if (flag === "--apply") {
    tables.forEach((table, i) => {
      const rows = table.map((row) => {
        const found = cache.get(row.launch?.id || row.id);
        return found?.metrics ? applyMetrics(row, found) : row;
      });
      const oneLine = !sources[i].trimEnd().includes("\n");
      const perRow = !oneLine && !sources[i].startsWith("[\n  {\n");
      const text = perRow ? "[\n" + rows.map((row) => JSON.stringify(row)).join(",\n") + "\n]"
        : JSON.stringify(rows, null, oneLine ? 0 : 2);
      writeFileSync(files[i], text + (sources[i].endsWith("\n") ? "\n" : ""));
    });
    console.log("Applied " + ids.filter((id) => cache.get(id)?.metrics).length + " of " + ids.length);
    return;
  }
  const pending = ids.filter((id) => !cache.get(id)?.metrics);
  let next = 0, failed = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < pending.length) {
      const row = await fetchPost(pending[next++]);
      if (!row.metrics) failed++;
      appendFileSync(cacheFile, JSON.stringify(row) + "\n");
    }
  }));
  console.log("Checked " + pending.length + ", unavailable " + failed);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
