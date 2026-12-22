// Public X searches are newest-first and may be truncated without a cursor.
// The caller supplies a search adapter and verifies each candidate separately.
import { postMillis } from "../lib/post-time.mjs";

const seconds = id => Math.floor(postMillis(id) / 1000);

export function searchWindows(launches) {
  return launches.map(({ launch }) => {
    const start = seconds(launch.id);
    return { root: launch.id, start, end: start + 1501 };
  }).sort((a, b) => b.start - a.start);
}

export function nextSearch(queue) {
  const batch = [];
  for (const window of queue) {
    // Exclude overlapping windows so one timestamp has only one possible
    // launch. The parent still has to be checked against the original post.
    if (batch.every(b => b.end <= window.start || b.start >= window.end)) batch.push(window);
    if (batch.length === 6) break;
  }
  const query = batch.map(({ root, start, end }) =>
    `(quoted_tweet_id:${root} since_time:${start} until_time:${end})`).join(" OR ");
  return { batch, url: "https://x.com/search?q=" + encodeURIComponent(query) + "&f=live" };
}

export function advanceSearch(queue, batch, ids) {
  if (!Array.isArray(ids) || ids.some(id => typeof id !== "string" || !/^\d{15,20}$/.test(id)))
    throw Error("Expected an array of public X post IDs");
  const remaining = new Map(queue.map(w => [w.root, w]));
  const candidates = new Map(batch.map(w => [w.root, []]));
  let matched = false;
  for (const id of new Set(ids)) {
    if (candidates.has(id)) continue;
    const time = seconds(id);
    const match = batch.find(b => b.start <= time && time < b.end);
    if (!match) continue;
    candidates.get(match.root).push(id);
    matched = true;
  }
  if (ids.length && !matched) throw Error("No matching posts in nonempty search response");
  const finished = [];
  for (const window of batch) {
    const { root, start, end } = window;
    const posts = candidates.get(root);
    // Results for one launch say nothing about the remaining pages of
    // another. Narrow every represented window independently. Keep absent
    // windows pending until a search actually returns an empty page.
    if (matched) {
      if (!posts.length) continue;
      const first = Math.min(...posts.map(seconds));
      // Overlap by one second for timestamp ties. On a repeated boundary
      // move past it so a duplicate page cannot stall the sweep.
      const before = Math.min(end - 1, first + 1);
      if (before > start) {
        remaining.set(root, { ...window, end: before });
        continue;
      }
    }
    remaining.delete(root);
    finished.push(root);
  }
  return { queue: [...remaining.values()], finished, candidates };
}

// Only an explicit empty page means no more results. A failed search must
// throw so callers can resume the last saved queue without losing a launch.
export async function collectWindows(queue, search, checkpoint) {
  while (queue.length) {
    const { batch, url } = nextSearch(queue);
    const result = advanceSearch(queue, batch, await search(url, batch));
    await checkpoint(result);
    queue = result.queue;
  }
}
