const postId = /^\d{1,19}$/;

function authorMap(page) {
  return new Map((page.includes?.users ?? []).map((user) => [user.id, user]));
}

function normalize(post, user) {
  const time = Date.parse(post?.created_at);
  const body = post?.note_tweet?.text ?? post?.text;
  if (!postId.test(post?.id) || !user?.username || !Number.isFinite(time) || typeof body !== "string")
    return null;
  return { id: post.id, handle: user.username, name: user.name || user.username, body };
}

// Each page is a separate request. Return usable rows from partial API
// responses, but surface request failures even after a successful page.
export async function fetchLaunch(id, { token, quotePages = false, maxPages = quotePages ? 1 : 5,
  fetchImpl = fetch, now = Date.now(), warn = console.warn } = {}) {
  if (typeof id !== "string" || !postId.test(id)) throw new Error("Invalid X post ID");
  if (typeof token !== "string" || !token.trim()) throw new Error("X bearer token required");
  if (!Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 50) {
    throw new Error("maxPages must be an integer from 1 to 50");
  }

  async function request(path, params = {}) {
    const url = new URL("https://api.x.com/2/tweets/" + path);
    url.search = new URLSearchParams({
      expansions: "author_id",
      "tweet.fields": "author_id,created_at,public_metrics,referenced_tweets,note_tweet,article",
      "user.fields": "username,name,public_metrics,verified",
      ...params,
    });
    let response;
    try {
      response = await fetchImpl(url.href, {
        signal: AbortSignal.timeout(30000),
        headers: { Authorization: "Bearer " + token.trim() },
        redirect: "error",
      });
    } catch {
      throw new Error("X API request failed");
    }
    if (response.status === 429) throw new Error("X API rate limit reached (429). Retry later.");
    if (!response.ok) throw new Error("X API request failed (HTTP " + response.status + ")");
    let page;
    try {
      page = await response.json();
    } catch {
      throw new Error("Invalid X API JSON response");
    }
    if (!page || (page.data == null && (page.errors?.length || page.meta?.result_count !== 0))) {
      throw new Error("X API returned no usable data");
    }
    return page;
  }

  const root = await request(id);
  const post = root.data;
  const launch = normalize(post, authorMap(root).get(post?.author_id));
  if (!launch || launch.id !== id) throw new Error("Incomplete X launch post or author");
  const start = Date.parse(post.created_at);
  launch.createdAt = new Date(start).toISOString();
  for (const [field, metric] of Object.entries({
    views: "impression_count",
    likes: "like_count",
    quoteCount: "quote_count",
    repostCount: "retweet_count",
  })) {
    if (Number.isSafeInteger(post.public_metrics?.[metric])) launch[field] = post.public_metrics[metric];
  }
  if (post.article?.title) launch.title = post.article.title;

  const quotes = new Map();
  const cursors = new Set();
  // X returns recent matches first. Search within the launch window before
  // applying the page limit, and check the parent ID on every result.
  const recent = now - start < 7 * 86400000 - 60000;
  const end = Math.min(start + 1500000, now - 11000);
  if (!quotePages && end <= start) throw Error("Too early to search. Retry after the post is indexed.");
  const search = {
    query: `quotes_of_tweet_id:${id} -is:retweet -is:reply`,
    start_time: new Date(Math.floor(start / 1000) * 1000).toISOString(),
    end_time: new Date((Math.floor(end / 1000) + 1) * 1000).toISOString(),
    sort_order: "recency",
  };
  let cursor, incomplete = false;
  for (let i = 0; i < maxPages; i++) {
    const page = await request(quotePages ? id + "/quote_tweets" : recent ? "search/recent" : "search/all", {
      max_results: "100",
      ...(!quotePages && search),
      ...(cursor && { [quotePages ? "pagination_token" : "next_token"]: cursor }),
    });
    const users = authorMap(page);
    if (page.errors?.length) incomplete = true;
    const rows = page.data ?? [];
    if (!Array.isArray(rows)) throw new Error("Invalid X quote page");
    for (const row of rows) {
      const user = users.get(row?.author_id);
      const quote = normalize(row, user);
      if (!quote || quote.id === id || quotes.has(quote.id)) continue;
      const refs = row.referenced_tweets;
      if ((!quotePages || refs) && (!Array.isArray(refs) ||
        !refs.some((ref) => ref.type === "quoted" && ref.id === id))) continue;
      if (refs?.some((ref) => ref.type === "replied_to" || ref.type === "retweeted")) continue;
      if (!quotePages && (row.author_id === post.author_id ||
        user.username.toLowerCase() === launch.handle.toLowerCase() || Date.parse(row.created_at) > end)) continue;
      const delay = (Date.parse(row.created_at) - start) / 1000;
      if (delay < 0) continue;
      quotes.set(row.id, {
        ...quote,
        delay: Math.floor(delay),
        quotedId: id,
        likes: row.public_metrics?.like_count ?? 0,
        views: row.public_metrics?.impression_count ?? 0,
        followers: user.public_metrics?.followers_count ?? 0,
        ...(typeof user.verified === "boolean" && { verified: user.verified }),
      });
    }
    cursor = page.meta?.next_token;
    if (!cursor) break;
    if (cursors.has(cursor) || i + 1 === maxPages) {
      incomplete = true;
      break;
    }
    cursors.add(cursor);
  }
  if (incomplete) warn("Partial X results. Earlier quotes may be missing. Check the page limit and API response.");
  const ordered = [...quotes.values()].sort((a, b) => a.delay - b.delay || Number(BigInt(a.id) - BigInt(b.id)));
  if (quotePages) return { launch, quotes: ordered };
  const creators = new Set();
  const selected = ordered.filter((quote) => {
    const handle = quote.handle.toLowerCase();
    if (creators.has(handle) || creators.size >= 25) return false;
    creators.add(handle);
    return true;
  });
  return { launch, quotes: selected };
}
