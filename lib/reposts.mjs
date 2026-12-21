// Repost totals are independent of the public accounts that X lists.
// The quota depends on the full sample, never the moving playhead.
export function repostMix({ launch, quotes, reposts = launch.repostCount, reposters = [] }) {
  const total = Number.isSafeInteger(reposts) && reposts >= 0 ? reposts : 0;
  const count = Math.min(total, Math.max(0, 25 - quotes.length));
  const people = [];
  const seen = new Set([launch.handle, ...quotes.map((q) => q.handle)].map((h) => h.toLowerCase()));
  for (const person of reposters) {
    if (people.length === count) break;
    const handle = person.handle.toLowerCase();
    if (seen.has(handle)) continue;
    seen.add(handle);
    people.push(person);
  }
  return { count, total, people };
}
