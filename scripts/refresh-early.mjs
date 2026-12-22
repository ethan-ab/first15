// Merge all pages of cached public FxTwitter responses before selecting authors.
// Each filename is the requested post ID, not an ID supplied by the response.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { postMillis } from "../lib/post-time.mjs";
import { connection, organizationFor } from "../site/verify.mjs";

const metric = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const read = path => JSON.parse(readFileSync(path, "utf8"));
const file = name => new URL("../site/" + name + ".json", import.meta.url);

function excerpt(value) {
  const text = String(value || "").replace(/https?:\/\/\S+|\S+@\S+\.\S+|[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ").trim();
  const part = Array.from(text.split(" ").slice(0, 20).join(" ")).slice(0, 150).join("");
  return part.length < text.length ? part + "…" : part;
}

function checkedQuote(id, tweet, launch) {
  const author = tweet?.author, parent = tweet?.quote;
  const handle = author?.screen_name;
  if (!launch || !/^\d{15,20}$/.test(id) || tweet?.id !== id || parent?.id !== launch.id ||
      !parent.author?.id || !author?.id || author.protected || parent.author.protected ||
      author.id === parent.author.id || !handle || !/^\w{1,15}$/.test(handle) ||
      handle.toLowerCase() === launch.handle.toLowerCase() ||
      tweet.replying_to_status || tweet.retweet || tweet.reposted_by) return null;
  const elapsed = postMillis(id) - postMillis(launch.id);
  if (elapsed < 0 || tweet.created_timestamp !== Math.floor(postMillis(id) / 1000)) return null;
  if (parent.created_timestamp != null && parent.created_timestamp !== Math.floor(postMillis(launch.id) / 1000))
    return null;
  const proof = connection(tweet, organizationFor(launch));
  const avatar = /^https:\/\/pbs\.twimg\.com\/profile_images\/[\w/-]+\.(?:png|jpe?g)$/i.test(author.avatar_url)
    ? author.avatar_url : undefined;
  return {
    id, handle, name: excerpt(author.name) || handle, body: excerpt(tweet.text),
    views: metric(tweet.views), likes: metric(tweet.likes), followers: metric(author.followers),
    avatar, bioChecked: Boolean(author.description?.trim()), parentCheck: "search",
    disclosure: proof.evidence && !proof.url ? proof : undefined,
  };
}

export function directQuote(id, tweet, launch) {
  const quote = checkedQuote(id, tweet, launch);
  return quote && postMillis(id) - postMillis(launch.id) <= 1500000 ? quote : null;
}

// An extended search can improve an archive without extending playback.
export function firstDayQuote(id, tweet, launch) {
  const quote = checkedQuote(id, tweet, launch);
  return quote && postMillis(id) - postMillis(launch.id) <= 86400000 ? quote : null;
}

export function mergeProofs({ launches, samples, early, archive }, responses) {
  const existing = new Map(archive.flatMap(item => item.quotes.map(q => [q.id, item.launch.id])));
  for (const table of [samples, early]) {
    for (const [root, posts] of Object.entries(table)) for (const q of posts) existing.set(q.id, root);
  }
  const changed = new Set();
  const conflicts = [];
  let added = 0, upgraded = 0;
  for (const [id, tweet] of responses) {
    if (existing.has(id)) {
      // Recheck the whole replay, including later provider results. Only
      // flag contradictions on a response for the requested post. Missing
      // or unavailable responses must never delete archived evidence.
      if (tweet?.id !== id || !tweet.author?.id || tweet.created_timestamp !== Math.floor(postMillis(id) / 1000)) continue;
      const root = existing.get(id);
      const quote = checkedQuote(id, tweet, launches.get(root));
      if (!quote) {
        conflicts.push({ id, root });
        continue;
      }
      const old = samples[root]?.find(q => q.id === id);
      if (old?.parentCheck === "provider" && old.handle.toLowerCase() === quote.handle.toLowerCase()) {
        old.parentCheck = "matched";
        upgraded++;
      }
      continue;
    }
    const root = tweet?.quote?.id;
    const quote = directQuote(id, tweet, launches.get(root));
    if (!quote) continue;
    (early[root] ??= []).push(quote);
    existing.set(id, root);
    changed.add(root);
    added++;
  }
  // Keep the original evidence even beyond the 25-creator display limit.
  for (const root of changed) early[root].sort((a, b) => Number(BigInt(a.id) - BigInt(b.id)));
  return { added, upgraded, launchesWithNewQuotes: changed.size, conflicts };
}

function* cached(dir) {
  for (const name of readdirSync(dir).sort()) {
    if (/^\d{15,20}\.json$/.test(name)) yield [name.slice(0, -5), read(join(dir, name)).tweet];
  }
}

function write(name, table) {
  const rows = Object.entries(table).filter(([, posts]) => posts.length).map(([id, posts]) =>
    '  "' + id + '": [\n    ' + posts.map(q => JSON.stringify(q)).join(",\n    ") + "\n  ]");
  writeFileSync(file(name), "{\n" + rows.join(",\n") + "\n}\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , dir, flag] = process.argv;
  if (!dir || (flag && flag !== "--apply")) throw Error("Usage: node scripts/refresh-early.mjs DIR [--apply]");
  const { catalog } = await import("../site/catalog.mjs");
  const launches = new Map(catalog.map(({ launch }) => [launch.id, launch]));
  const samples = read(file("samples")), early = read(file("early")), archive = read(file("launches"));
  const result = mergeProofs({ launches, samples, early, archive }, cached(dir));
  console.log(result);
  if (result.conflicts.length) {
    console.error("Review conflicting source posts before applying this refresh.");
    process.exitCode = 1;
  } else if (flag === "--apply") {
    write("early", early);
    write("samples", samples);
  }
}
