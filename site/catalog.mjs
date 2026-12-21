import { readFileSync } from "node:fs";

export const catalog = JSON.parse(readFileSync(new URL("./launches.json", import.meta.url), "utf8"));
const recent = JSON.parse(readFileSync(new URL("./recent.json", import.meta.url), "utf8"));
const samples = JSON.parse(readFileSync(new URL("./samples.json", import.meta.url), "utf8"));
const early = JSON.parse(readFileSync(new URL("./early.json", import.meta.url), "utf8"));
const postMillis = (id) => Number(BigInt(id) >> 22n) + 1288834974657;
for (const row of recent) {
  const { id, handle, name, title, views, likes, quoteCount, body = "", ...meta } = row;
  const createdAt = new Date(postMillis(id)).toISOString();
  catalog.push({
    launch: {
      id,
      handle,
      name: name || title.split(" · ")[0],
      title,
      body,
      createdAt,
      views,
      likes,
      ...(quoteCount != null ? { quoteCount } : {}),
    },
    ...meta,
    snapshot: "2026-12-21",
    quotes: [],
  });
}
for (const item of catalog) {
  const id = item.launch.id;
  if (!samples[id] && !early[id]) continue;
  const byId = new Map(item.quotes.map((q) => [q.id, q]));
  item.avatars ??= Object.create(null);
  item.checks = Object.create(null);
  for (const { avatar, disclosure, bioChecked, parentCheck, ...q } of [...(samples[id] || []), ...(early[id] || [])]) {
    if (avatar) item.avatars[q.handle] = avatar;
    item.checks[q.id] = { disclosure, bioChecked, parentCheck };
    const delay = Math.floor((postMillis(q.id) - postMillis(id)) / 1000);
    byId.set(q.id, { ...q, quotedId: id, delay });
  }
  // Apply the creator limit after combining the archive and the newer sample.
  const seen = new Set();
  item.quotes = [];
  for (const quote of [...byId.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    const handle = quote.handle.toLowerCase();
    if (seen.has(handle) || handle === item.launch.handle.toLowerCase()) continue;
    seen.add(handle);
    item.quotes.push(quote);
    if (seen.size === 25) break;
  }
  // Counts and affiliations describe only posts visible in the selected replay.
  const selected = new Set(item.quotes.map((q) => q.id));
  for (const key of Object.keys(item.checks)) if (!selected.has(key)) delete item.checks[key];
}
