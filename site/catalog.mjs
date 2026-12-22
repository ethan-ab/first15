import { readFileSync } from "node:fs";
import { postMillis, elapsedSeconds } from "../lib/post-time.mjs";

export const catalog = JSON.parse(readFileSync(new URL("./launches.json", import.meta.url), "utf8"));
const recent = JSON.parse(readFileSync(new URL("./recent.json", import.meta.url), "utf8"));
const samples = JSON.parse(readFileSync(new URL("./samples.json", import.meta.url), "utf8"));
const early = JSON.parse(readFileSync(new URL("./early.json", import.meta.url), "utf8"));
const accounts = JSON.parse(readFileSync(new URL("./reposters.json", import.meta.url), "utf8"));
const reviews = JSON.parse(readFileSync(new URL("./video-review.json", import.meta.url), "utf8"));
export const originals = JSON.parse(readFileSync(new URL("./originals.json", import.meta.url), "utf8"));
for (const row of recent) {
  const { id, handle, name, title, views, likes, quoteCount, body = "", ...meta } = row;
  catalog.push({
    launch: {
      id,
      handle,
      name: name || title.split(" · ")[0],
      title,
      body,
      views,
      likes,
      ...(quoteCount != null ? { quoteCount } : {}),
    },
    ...meta,
    // Without a recorded capture time the age of these counts is unknown.
    ...(meta.capturedAt ? { snapshot: meta.capturedAt.slice(0, 10) } : {}),
    quotes: [],
  });
}
for (const item of catalog) {
  const { id, handle } = item.launch;
  if (reviews[id]) item.review = reviews[id];
  const source = originals[id];
  const posted = postMillis(id);
  if (source?.postedAt != null && source.postedAt !== Math.floor(posted / 1000))
    throw Error("Source timestamp disagrees with X post " + id);
  item.launch.createdAt = new Date(posted).toISOString();
  item.avatars ??= Object.create(null);
  // Prefer the author of this exact post. Archived profile fallbacks are
  // marked separately in the audit because handles can change.
  if (source?.avatar) item.avatars[handle] = source.avatar;
  if (accounts[id]) {
    item.reposters = accounts[id].map(({ handle, name, avatar }) => {
      if (avatar && !Object.hasOwn(item.avatars, handle)) item.avatars[handle] = avatar;
      return { handle, name };
    });
  }
  const byId = new Map();
  item.checks = Object.create(null);
  for (const { parentCheck, checkedVia, ...quote } of item.quotes) {
    if (parentCheck) item.checks[quote.id] = { parentCheck, checkedVia };
    byId.set(quote.id, quote);
  }
  for (const { avatar, disclosure, bioChecked, parentCheck, checkedVia, ...q } of [...(samples[id] || []), ...(early[id] || [])]) {
    if (avatar && q.handle.toLowerCase() !== handle.toLowerCase()) item.avatars[q.handle] = avatar;
    item.checks[q.id] = { disclosure, bioChecked, parentCheck, checkedVia };
    byId.set(q.id, { ...q, quotedId: id });
  }
  // Keep the direct-post evidence independently of the 25 places on the map.
  // Repeated authors and later pages still matter for measuring coverage.
  item.verifiedEarly = [];
  const seen = new Set();
  item.quotes = [];
  for (const quote of [...byId.values()].sort((a, b) => Number(BigInt(a.id) - BigInt(b.id)))) {
    const delay = elapsedSeconds(quote.id, id);
    if (delay < 0 || quote.quotedId !== id) throw Error("Invalid quote " + quote.id + " for " + id);
    if (!["search", "matched"].includes(item.checks[quote.id]?.parentCheck))
      throw Error("Unverified library quote " + quote.id + " for " + id);
    const handle = quote.handle.toLowerCase();
    if (handle === item.launch.handle.toLowerCase()) continue;
    if (postMillis(quote.id) - posted <= 1500000) {
      item.verifiedEarly.push([quote.id, quote.handle]);
    }
    if (seen.has(handle) || seen.size === 25) continue;
    seen.add(handle);
    item.quotes.push({ ...quote, delay });
  }
  // Counts and affiliations describe only posts visible in the selected replay.
  const selected = new Set(item.quotes.map((q) => q.id));
  for (const key of Object.keys(item.checks)) if (!selected.has(key)) delete item.checks[key];
}
