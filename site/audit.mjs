import { postMillis, elapsedSeconds, launchQuotes } from "../lib/post-time.mjs";
import { repostMix } from "../lib/reposts.mjs";
import { isClip } from "../lib/media.mjs";

const iso = (id) => new Date(postMillis(id)).toISOString();
const link = (post) => "https://x.com/" + post.handle + "/status/" + post.id;

// Keep every launch in the export, including launches without a replay.
// The CSV uses links so spreadsheets never round 19-digit post IDs.
export function auditCatalog(catalog, originals) {
  const rows = [[
    "Account", "Original X post", "Posted UTC", "Timestamp source", "Account image", "Image source",
    "Bookmarks", "Metrics captured UTC", "Reported quotes", "Sampled quotes", "Direct quotes verified", "Sampled within 25 minutes",
    "Earliest sampled post", "Earliest sampled UTC", "Delay in whole seconds",
    "Reported reposts", "Reposts shown", "Identified repost accounts",
    "Media", "Last sampled post", "Last sampled UTC", "Last delay in seconds",
    "Longest gap between sampled quotes in seconds", "Verified within 25 minutes", "Later sampled quotes",
    "Last sample within 25 minutes UTC", "Funding announcement",
    "Verified early posts before map limit", "Verified early authors before map limit",
    "Video source check", "Early X search", "Coverage",
  ]];
  const launches = new Set();
  const posts = new Set();
  for (const item of catalog) {
    const { launch, quotes, checks, avatars, bookmarks, capturedAt } = item;
    const mix = repostMix(item);
    const { id, handle } = launch;
    if (isClip(item.video) && !item.video.includes("/tweet_video/") &&
        (typeof item.review?.original !== "boolean" || !["searched", "earlier", "partial"].includes(item.review.search)))
      throw Error("Missing video review for " + id);
    const source = originals[id];
    if (launches.has(id) || launch.createdAt !== iso(id) ||
        (source?.postedAt != null && source.postedAt !== Math.floor(postMillis(id) / 1000)))
      throw Error("Duplicate launch or inconsistent publication time for " + id);
    launches.add(id);
    let previous = postMillis(id);
    let verified = 0;
    const window = launchQuotes(item);
    const early = window.length;
    let earlyVerified = 0;
    let longestGap = 0;
    for (const q of quotes) {
      const time = postMillis(q.id);
      if (posts.has(q.id) || q.quotedId !== id || time < previous || q.delay !== elapsedSeconds(q.id, id))
        throw Error("Duplicate, misattributed or mistimed quote " + q.id + " on " + id);
      posts.add(q.id);
      if (q !== quotes[0]) longestGap = Math.max(longestGap, Math.floor((time - previous) / 1000));
      previous = time;
      if (["matched", "search"].includes(checks?.[q.id]?.parentCheck)) {
        verified++;
        if (window.includes(q)) earlyVerified++;
      } else throw Error("Unverified quote " + q.id + " on " + id);
    }
    const first = quotes[0];
    const last = quotes.at(-1);
    const evidence = item.verifiedEarly || [];
    const authors = new Set();
    let lastId = BigInt(id);
    for (const [quoteId, author] of evidence) {
      if (BigInt(quoteId) <= lastId || postMillis(quoteId) - postMillis(id) > 1500000)
        throw Error("Invalid early quote evidence for " + id);
      lastId = BigInt(quoteId);
      authors.add(author.toLowerCase());
    }
    rows.push([
      handle, link(launch), launch.createdAt, source?.postedAt != null ? "Post ID and FxTwitter" : "Post ID only",
      avatars?.[handle] || "", !avatars?.[handle] ? "" : source?.profileOnly || !source?.postedAt ? "Account profile" : "Original post",
      bookmarks ?? "", capturedAt || "Unknown", launch.quoteCount ?? "", quotes.length, verified, early,
      first ? link(first) : "", first ? iso(first.id) : "", first?.delay ?? "",
      item.reposts ?? "", mix.count, mix.people.length,
      item.video?.includes("/tweet_video/") ? "GIF" : item.video ? "Video" : "No video file",
      last ? link(last) : "", last ? iso(last.id) : "", last?.delay ?? "",
      quotes.length > 1 ? longestGap : "",
      earlyVerified, quotes.length - early, early ? iso(window.at(-1).id) : "", item.funding ? "Yes" : "",
      evidence.length, authors.size,
      item.review ? (item.review.original ? "Matched post and video" : "Original unavailable") : "",
      item.review?.search ?? "",
      !first ? "No sample" : early ? "Early sample" : "Earlier activity unknown",
    ]);
  }
  return rows.map((row) => row.map((field) => '"' + String(field).replaceAll('"', '""') + '"').join(",")).join("\r\n") + "\r\n";
}
