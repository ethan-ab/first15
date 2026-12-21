function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// Keep the first spelling and snapshot of each post across overlapping reports.
export function compare(reports) {
  const creators = new Map();
  const seen = new Set();
  for (const { launch, quotes } of reports) {
    const brand = launch.handle.replace(/^@/, "").toLowerCase();
    for (const quote of quotes) {
      const id = String(quote.id);
      if (seen.has(id)) continue;
      seen.add(id);

      const handle = quote.handle.replace(/^@/, "");
      const key = handle.toLowerCase();
      if (!creators.has(key)) {
        creators.set(key, {
          handle,
          name: quote.name,
          launches: new Set(),
          brands: new Set(),
          views: [],
          delays: [],
          posts: [],
        });
      }
      const creator = creators.get(key);
      creator.launches.add(String(launch.id));
      creator.brands.add(brand);
      creator.views.push(quote.views);
      creator.delays.push(quote.delay);
      creator.posts.push(`https://x.com/${creator.handle}/status/${id}`);
    }
  }

  return Array.from(creators.values(), (creator) => ({
    handle: creator.handle,
    name: creator.name,
    launches: creator.launches.size,
    brands: creator.brands.size,
    medianViews: median(creator.views),
    medianDelay: median(creator.delays),
    posts: creator.posts,
  })).sort(
    (a, b) =>
      b.launches - a.launches ||
      (b.medianViews ?? -Infinity) - (a.medianViews ?? -Infinity) ||
      a.handle.localeCompare(b.handle, "en"),
  );
}
