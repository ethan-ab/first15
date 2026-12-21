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
export async function fetchLaunch(id, { token, maxPages = 1, fetchImpl = fetch } = {}) {
  if (typeof id !== "string" || !postId.test(id)) throw new Error("Invalid X post ID");
  if (typeof token !== "string" || !token.trim()) throw new Error("X bearer token required");
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) {
    throw new Error("maxPages must be a positive integer");
  }

  async function request(path, params = {}) {
    const url = new URL("https://api.x.com/2/tweets/" + id + path);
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

  const root = await request("");
  const post = root.data;
  const launch = normalize(post, authorMap(root).get(post?.author_id));
  if (!launch || launch.id !== id) throw new Error("Incomplete X launch post or author");
  const start = Date.parse(post.created_at);
  launch.createdAt = new Date(start).toISOString();
  for (const [field, metric] of Object.entries({
    views: "impression_count",
    likes: "like_count",
    quoteCount: "quote_count",
  })) {
    if (Number.isSafeInteger(post.public_metrics?.[metric])) launch[field] = post.public_metrics[metric];
  }
  if (post.article?.title) launch.title = post.article.title;

  const quotes = new Map();
  const cursors = new Set();
  let cursor;
  for (let i = 0; i < maxPages; i++) {
    const page = await request("/quote_tweets", {
      max_results: "100",
      ...(cursor && { pagination_token: cursor }),
    });
    const users = authorMap(page);
    const rows = page.data ?? [];
    if (!Array.isArray(rows)) throw new Error("Invalid X quote page");
    for (const row of rows) {
      const user = users.get(row?.author_id);
      const quote = normalize(row, user);
      if (!quote || quote.id === id || quotes.has(quote.id)) continue;
      // The endpoint establishes the target when references are absent.
      if (
        row.referenced_tweets &&
        !row.referenced_tweets.some((ref) => ref.type === "quoted" && ref.id === id)
      )
        continue;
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
    if (!cursor || cursors.has(cursor)) break;
    cursors.add(cursor);
  }
  return { launch, quotes: [...quotes.values()] };
}
