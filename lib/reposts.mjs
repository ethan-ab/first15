// Repost totals are independent of the public accounts that X lists.
// The quota depends on the full sample, never the moving playhead.
export function repostMix({ launch, quotes, reposts = launch.repostCount, reposters = [] }) {
  const total = Number.isSafeInteger(reposts) && reposts >= 0 ? reposts : 0;
  const limit = Math.min(total, Math.max(0, 25 - quotes.length));
  const people = [];
  const seen = new Set([launch.handle, ...quotes.map((q) => q.handle)].map((h) => h.toLowerCase()));
  for (const person of reposters) {
    if (people.length === limit) break;
    const handle = person.handle.toLowerCase();
    if (seen.has(handle)) continue;
    seen.add(handle);
    people.push(person);
  }
  return { count: people.length, total, people };
}

// Presentation only. Space the sample across the playable part of the replay,
// excluding the gap before the first quote. No repost gets a publication time.
export function revealedReposts(count, seconds, start, end) {
  if (seconds >= end) return count;
  if (seconds <= start) return 0;
  return Math.round(count * (seconds - start) / (end - start));
}

// Only quotes have a timestamp or engagement metrics. Keep unranked
// accounts together after ranked quotes when a quote sort is selected.
export function activityFeed(quotes, reposts, sort) {
  if (sort === "reposts") return [...reposts, ...quotes];
  if (sort !== "mixed") return [...quotes, ...reposts];
  const rows = [];
  for (let i = 0; i < Math.max(quotes.length, reposts.length); i++) {
    if (i < quotes.length) rows.push(quotes[i]);
    if (i < reposts.length) rows.push(reposts[i]);
  }
  return rows;
}
