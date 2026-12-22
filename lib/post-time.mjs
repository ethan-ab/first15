// X Snowflakes encode milliseconds since X's epoch above the low 22 bits.
// Always decode both IDs before rounding the elapsed time to whole seconds.
export function postMillis(id) {
  return Number(BigInt(id) >> 22n) + 1288834974657;
}

export function elapsedSeconds(post, origin) {
  return Math.floor((postMillis(post) - postMillis(origin)) / 1000);
}

// Check the exact boundary before converting timestamps to display seconds.
export function launchQuotes({ launch, quotes }) {
  const start = postMillis(launch.id);
  const authors = new Set();
  // Both the catalog and in-tab additions are ordered by publication time.
  // In-tab batches can include multiple posts by one author or more than 25.
  return quotes.filter(q => {
    const ms = postMillis(q.id) - start;
    if (ms < 0 || ms > 25 * 60 * 1000 || authors.size >= 25) return false;
    const author = q.handle.toLowerCase();
    if (authors.has(author)) return false;
    authors.add(author);
    return true;
  });
}
