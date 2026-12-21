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
  const options = mock(
    root,
    {
      includes,
      meta,
      errors: [{}],
      data: [
        row,
        { ...row, id: "3", author_id: "missing" },
        { ...row, id: "4", created_at: "?" },
        { ...row, id: "5", referenced_tweets: [{ type: "quoted", id: "2" }] },
      ],
    },
    { includes, meta, data: [row, { ...row, id: "6" }] },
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
  for (const maxPages of [0, -1, 1.5, Infinity]) {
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
