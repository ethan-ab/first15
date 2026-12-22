// X Snowflakes encode milliseconds since X's epoch above the low 22 bits.
// Always decode both IDs before rounding the elapsed time to whole seconds.
export function postMillis(id) {
  return Number(BigInt(id) >> 22n) + 1288834974657;
}

export function elapsedSeconds(post, origin) {
  return Math.floor((postMillis(post) - postMillis(origin)) / 1000);
}

// A replay covers the first 25 creators, however long they took to quote.
export function launchQuotes({ launch, quotes, review, checks }) {
  const start = postMillis(launch.id);
  const authors = new Set();
  // Both the catalog and in-tab additions are ordered by publication time.
  // In-tab batches can include multiple posts by one author or more than 25.
  return quotes.filter(q => {
    // Reviewed library entries need a direct parent check. Locally supplied
    // snapshots have their own input contract and no library review record.
    if (review && !["search", "matched", "direct"].includes(checks?.[q.id]?.parentCheck)) return false;
    const ms = postMillis(q.id) - start;
    if (ms < 0 || authors.size >= 25) return false;
    const author = q.handle.toLowerCase();
    if (authors.has(author)) return false;
    authors.add(author);
    return true;
  });
}

// Coverage only: shows whether a sample reaches back to the launch itself.
// Check the exact boundary before converting timestamps to display seconds.
export function earlyQuotes(item) {
  const start = postMillis(item.launch.id);
  return launchQuotes(item).filter(q => postMillis(q.id) - start <= 25 * 60 * 1000);
}
