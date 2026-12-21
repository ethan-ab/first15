import { test } from "node:test";
import assert from "node:assert/strict";
import { connection, quoteIds, postLink, verifyLinks } from "../site/verify.mjs";
const id = "2134967586010054736";
const later = "2134971258278121910";
const root = { id, author: { screen_name: "company" }, text: "launch" };
const q = {
  id: later,
  quote: { id },
  author: { screen_name: "creator", description: "Engineer at @company" },
  text: "check this out",
};
test("only parse full X links and deduplicate by ID", () => {
  assert.equal(postLink("https://x.com/company/status/" + id + "?x=1").id, id);
  assert.equal(postLink("https://x.com.example.org/company/status/" + id), null);
  assert.deepEqual(
    quoteIds(
      "https://x.com/company/status/" +
        id +
        " https://twitter.com/foo/status/" +
        later +
        " https://x.com/foo/status/" +
        later,
      id,
    ),
    [later],
  );
  assert.throws(() => quoteIds("no links", id));
  assert.throws(() =>
    quoteIds(
      Array.from({ length: 26 }, (_, i) => "https://x.com/foo/status/" + (BigInt(later) + BigInt(i))).join(
        " ",
      ),
      id,
    ),
  );
});
test("verify the original and parent, reject self-quotes, keep missing counts and ignore injected photos", async () => {
  const unrelated = String(BigInt(later) + 1n),
    own = String(BigInt(later) + 2n);
  const data = {
    [id]: root,
    [later]: {
      ...q,
      author: { ...q.author, avatar_url: 'https://pbs.twimg.com/profile_images/image.jpg" onerror="bad' },
    },
    [unrelated]: { ...q, id: unrelated, quote: { id: own } },
    [own]: { ...q, id: own, author: { screen_name: "COMPANY" } },
  };
  const report = await verifyLinks(id, [later, unrelated, own], async (i) => data[i]);
  assert.equal(report.quotes.length, 1);
  assert.equal(report.quotes[0].views, null);
  assert.equal(report.quotes[0].delay, 875);
  assert.deepEqual(report.rejected, [unrelated, own]);
  assert.equal(Object.keys(report.avatars).length, 0);
  await assert.rejects(
    verifyLinks(id, [unrelated], async (i) => data[i]),
    /No direct quotes/,
  );
  await assert.rejects(
    verifyLinks(id, [later], async () => q),
    /launch could not be verified/,
  );
});
test("pasted answers use the verified launch author for affiliation checks", async () => {
  const post = postLink("https://x.com/alias/status/" + id);
  const links = quoteIds(
    "https://x.com/alias/status/" + id + "\nhttps://x.com/creator/status/" + later,
    post.id,
  );
  const report = await verifyLinks(post.id, links, async (i) => (i === id ? root : q));
  assert.equal(report.company, "company");
  assert.equal(report.quotes[0].connection.label, "Self-reported team");
});
test("company override targets the company even when a founder posted the launch", async () => {
  const report = await verifyLinks(
    id,
    [later],
    async (i) => (i === id ? { ...root, author: { screen_name: "founder" } } : q),
    () => {},
    "COMPANY",
  );
  assert.equal(report.quotes[0].connection.source, "Profile");
  assert.equal(report.company, "COMPANY");
  await assert.rejects(
    verifyLinks(
      id,
      [later],
      async () => q,
      () => {},
      "bad handle",
    ),
    /company handle/,
  );
});
test("only direct statements about the exact handle count as affiliation evidence", () => {
  assert.equal(connection(q, "company").label, "Self-reported team");
  assert.equal(connection(q, "comp").label, "Unknown");
  assert.equal(connection({ ...q, text: "Not affiliated with @company" }, "company").label, "Unknown");
  assert.equal(
    connection({ text: "I am not affiliated with @company." }, "company").label,
    "Denies affiliation",
  );
  assert.equal(
    connection({ text: "Paid partnership with @company" }, "company").label,
    "Disclosed partnership",
  );
  assert.equal(connection({ text: "Investor in @company" }, "company").source, "Quote");
  for (const text of [
    "@company is excellent",
    "I used to work at @company",
    "I work at @company_alt",
    "Founder of @another",
    "They say I work at @company",
    "Verified",
  ])
    assert.equal(connection({ text }, "company").label, "Unknown");
});
