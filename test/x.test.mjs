import test from "node:test";
import assert from "node:assert/strict";
import { fetchLaunch } from "../lib/x.mjs";

const id = "2134967586010054736";
const token = "mock-secret";
const includes = { users: [{ id: "1", username: "maker", name: "Maker" }] };
const root = {
  data: { id, author_id: "1", text: "Launch", created_at: "2026-01-01T00:00:00Z" },
  includes,
};
const row = { ...root.data, id: "2", created_at: "2026-01-01T00:01:05Z" };

function mock(...pages) {
  const calls = [];
  async function fetchImpl(url, options) {
    calls.push({ url: new URL(url), options });
    const page = pages.shift();
    if (page instanceof Error) throw page;
    return page instanceof Response ? page : Response.json(page);
  }
  return { calls, token, fetchImpl };
}

test("launch search combines pages before selecting the earliest 25 distinct direct quote authors", async () => {
  const users = Array.from({ length: 28 }, (_, i) => ({ id: String(i + 2), username: "fan" + i }));
  const rows = users.map((user, i) => ({
    ...row, author_id: user.id, id: String(100 + i), referenced_tweets: [{ type: "quoted", id }],
    created_at: new Date(Date.parse(root.data.created_at) + 1000 * (i + 1)).toISOString(),
  }));
  const common = { includes: { users: [...users, ...includes.users] }, meta: { next_token: "more+" } };
  const options = mock(root, { ...common, data: rows.slice(5).reverse() }, { ...common, data: [
    { ...rows[0], id: "200", created_at: row.created_at },
    ...rows.slice(0, 5).reverse(),
  ] });
  const result = await fetchLaunch(id, { ...options, maxPages: 5, now: Date.parse("2026-01-03") });
  assert.deepEqual(result.quotes.map((q) => q.id), rows.slice(0, 25).map((q) => q.id));
  assert.equal(options.calls.length, 3);
  const { pathname, searchParams } = options.calls[1].url;
  assert.equal(pathname, "/2/tweets/search/recent");
  assert.equal(searchParams.get("query"), `quotes_of_tweet_id:${id} -is:retweet`);
  assert.equal(searchParams.get("start_time"), "2026-01-01T00:00:00.000Z");
  assert.equal(searchParams.get("end_time"), "2026-01-01T00:25:01.000Z");
  assert.equal(options.calls[2].url.searchParams.get("next_token"), "more+");
});

test("short newest-first pages do not stop the default launch search", async () => {
  const page = (first, count, next_token) => {
    const users = Array.from({ length: count }, (_, n) => ({ id: String(first + n), username: "user" + (first + n) }));
    return {
      includes: { users }, meta: { next_token },
      data: users.map(user => ({
        ...row, author_id: user.id, id: user.id, referenced_tweets: [{ type: "quoted", id }],
        created_at: new Date(Date.parse(root.data.created_at) + Number(user.id) * 1000).toISOString(),
      })).reverse(),
    };
  };
  const options = mock(root, page(32, 8, "earlier"), page(7, 25, "first"), page(2, 5));
  const result = await fetchLaunch(id, options);
  assert.equal(options.calls.length, 4);
  assert.deepEqual(result.quotes.map(q => q.delay), Array.from({ length: 25 }, (_, n) => n + 2));
  const warnings = [];
  const limited = mock(root, page(32, 8, "earlier"));
  await fetchLaunch(id, { ...limited, maxPages: 1, warn: message => warnings.push(message) });
  assert.equal(limited.calls.length, 2);
  assert.match(warnings[0], /Earlier quotes may be missing/);
});

test("archive search keeps replies that quote the launch and rejects other replies, reposts, wrong or unknown parents, self quotes and out-of-window posts", async () => {
  const ref = { type: "quoted", id };
  const direct = { ...row, author_id: "2", referenced_tweets: [ref] };
  const options = mock(root, {
    includes: { users: [...includes.users, { id: "2", username: "fan" }, { id: "12", username: "late" }] },
    data: [
      { ...direct, id: "3", referenced_tweets: [ref, { type: "replied_to", id }] },
      { ...direct, id: "31", referenced_tweets: [{ type: "replied_to", id }] },
      { ...direct, id: "4", referenced_tweets: [ref, { type: "retweeted", id }] },
      { ...direct, id: "5", referenced_tweets: [{ ...ref, id: "3" }] },
      { ...direct, id: "6", referenced_tweets: undefined },
      { ...direct, id: "7", author_id: "1" },
      { ...direct, id: "8", created_at: "2025-12-31T23:59:59Z" },
      { ...direct, id: "9", author_id: "12", created_at: "2026-01-01T00:25:00.001Z" },
      { ...direct, id: "10", author_id: "12", created_at: "2026-01-01T00:25:00Z" },
    ],
  });
  const result = await fetchLaunch(id, { ...options, now: Date.parse("2026-02-01") });
  assert.equal(options.calls[1].url.pathname, "/2/tweets/search/all");
  assert.deepEqual(result.quotes.map((q) => q.id), ["3", "10"]);
});

test("maps expanded authors and metrics with one explicit direct quote page", async () => {
  const options = mock(root, {
    includes: {
      users: [
        { id: "3", username: "fan", name: "Fan", verified: true, public_metrics: { followers_count: 70 } },
      ],
    },
    data: [
      {
        ...row,
        author_id: "3",
        note_tweet: { text: "Full quote" },
        referenced_tweets: [{ type: "quoted", id }],
        public_metrics: { like_count: 4, impression_count: 123 },
      },
    ],
    meta: { next_token: "more" },
  });
  assert.deepEqual(await fetchLaunch(id, { ...options, quotePages: true }), {
    launch: { id, handle: "maker", name: "Maker", body: "Launch", createdAt: "2026-01-01T00:00:00.000Z" },
    quotes: [
      {
        id: "2",
        handle: "fan",
        name: "Fan",
        body: "Full quote",
        delay: 65,
        likes: 4,
        views: 123,
        followers: 70,
        verified: true,
        quotedId: id,
      },
    ],
  });
  const base = "https://api.x.com/2/tweets/" + id;
  assert.deepEqual(
    options.calls.map(({ url }) => url.origin + url.pathname),
    [base, base + "/quote_tweets"],
  );
  for (const { url, options: request } of options.calls) {
    assert.equal(request.headers.Authorization, "Bearer " + token);
    assert.equal(url.href.includes(token), false);
    assert.equal(url.searchParams.get("expansions"), "author_id");
    assert.match(url.searchParams.get("tweet.fields"), /created_at/);
    assert.match(url.searchParams.get("user.fields"), /public_metrics/);
  }
});

test("keeps partial pages, skips invalid and indirect rows, stops repeated cursors", async () => {
  const meta = { next_token: "a+b" };
  const authors = { users: [...includes.users, { id: "2", username: "fan" }] };
  const direct = { ...row, author_id: "2", referenced_tweets: [{ type: "quoted", id }] };
  const options = mock(
    root,
    {
      includes: authors,
      meta,
      errors: [{}],
      data: [
        direct,
        { ...direct, id: "3", author_id: "missing" },
        { ...direct, id: "4", created_at: "?" },
        { ...direct, id: "5", referenced_tweets: [{ type: "quoted", id: "2" }] },
        { ...direct, id: "7", referenced_tweets: undefined },
        { ...direct, id: "8", author_id: "1" },
        { ...direct, id: "9", referenced_tweets: [{ type: "replied_to", id }] },
      ],
    },
    { includes: authors, meta, data: [direct, { ...direct, id: "6" }] },
  );
  const { quotes } = await fetchLaunch(id, { ...options, quotePages: true, maxPages: 5 });
  assert.deepEqual(
    quotes.map((q) => q.id),
    ["2", "6"],
  );
  assert.equal(quotes[0].views, 0);
  assert.equal(options.calls[2].url.searchParams.get("pagination_token"), "a+b");
});

test("accepts empty results and validates options before fetching", async () => {
  const options = mock(root, { meta: { result_count: 0 } });
  await assert.rejects(fetchLaunch("../", options), /ID/);
  await assert.rejects(fetchLaunch(id, { ...options, token: "" }), /token/);
  for (const maxPages of [0, -1, 1.5, 51, Infinity]) {
    await assert.rejects(fetchLaunch(id, { ...options, maxPages }), /maxPages/);
  }
  assert.equal(options.calls.length, 0);
  assert.deepEqual((await fetchLaunch(id, options)).quotes, []);
});

test("reports failures without leaking secrets or returning misleading empty results", async () => {
  for (const [failure, pattern] of [
    [new Error(token), /failed/],
    [new Response(token), /JSON/],
    [new Response(token, { status: 401 }), /401/],
    [new Response(token, { status: 429 }), /rate limit/],
    [{ errors: [{ detail: token }] }, /no usable data/],
  ]) {
    await assert.rejects(fetchLaunch(id, mock(root, failure)), (error) => {
      assert.match(error.message, pattern);
      assert.ok(!error.stack.includes(token));
      return true;
    });
  }
});
