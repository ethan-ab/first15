import { test } from "node:test";
import assert from "node:assert/strict";
import { connection, organizationFor, quoteIds, postLink, verifyLinks } from "../site/verify.mjs";
import { postMedia } from "../lib/media.mjs";
const id = "2134967586010054736";
const later = "2134971258278121910";
const root = { id, author: { screen_name: "company" }, text: "launch" };
const q = {
  id: later,
  quote: { id },
  author: { screen_name: "creator", description: "Engineer at @company" },
  text: "check this out",
};
test("new replays reuse only the verified original's media, without extra lookups", async () => {
  const poster = "https://pbs.twimg.com/tweet_video_thumb/demo.jpg";
  const video = "https://video.twimg.com/tweet_video/demo.mp4";
  const gif = { type: "gif", thumbnail_url: poster, url: video };
  const reads = [];
  const report = await verifyLinks(id, [later], async (key) => {
    reads.push(key);
    if (key === id) return { ...root, media: { all: [gif] } };
    return { ...q, media: { all: [{ type: "photo", url: "https://pbs.twimg.com/media/quote.jpg" }] } };
  });
  assert.deepEqual(reads, [id, later]);
  assert.equal(report.poster, poster);
  assert.equal(report.video, video);
  assert.deepEqual(postMedia({ quote: { media: { all: [gif] } } }), {});
  assert.deepEqual(postMedia({ media: { videos: [{ ...gif, url: video + '" onplay="bad' }] } }), { poster });
  assert.deepEqual(postMedia({ media: { all: [{ ...gif, thumbnail_url: "https://other.invalid/demo.jpg" }] } }), {});
});

test("photo queries are removed and videos prefer a playable 720p MP4", () => {
  const poster = "https://pbs.twimg.com/media/photo.jpg";
  const photo = { type: "photo", url: poster + "?name=orig" };
  const video = "https://video.twimg.com/amplify_video/123/vid/avc1/1280x720/demo.mp4?tag=29";
  const clip = {
    type: "video", thumbnail_url: poster, url: video.replace("1280x720", "1920x1080"),
    formats: [null, { url: video.replace("avc1", "av1") }, { url: video }],
  };
  assert.deepEqual(postMedia({ media: { photos: [photo] } }), { poster });
  assert.deepEqual(postMedia({ media: { all: [photo, clip] } }), { poster, video });
  assert.deepEqual(postMedia({ media: { all: [null, {}, { type: "photo", url: [] }] } }), {});
});

test("official accounts require the right organization and an exact account handle", () => {
  const account = (screen_name) => ({ author: { screen_name, name: "OpenAI Developers" } });
  const proof = connection(account("OpenAIDevs"), "openai");
  assert.equal(proof.label, "Official account");
  assert.match(proof.url, /^https:\/\/help\.openai\.com\//);
  assert.equal(connection(account("OpenAIDevsNews"), "OpenAI").label, "Unknown");
  assert.equal(connection(account("OpenAIDevs"), "another").label, "Unknown");
  assert.equal(organizationFor({ handle: "chatGPTapp" }), "OpenAI");
  assert.equal(organizationFor({ handle: "thsottiaux", id }), "thsottiaux");
});
test("bios support multiple clauses but reject praise, conflicting statements and partial handles", () => {
  const bio = (description) => connection({ author: { description } }, "studio").label;
  assert.equal(bio("Software engineer at @Studio · previously @example"), "Self-reported team");
  assert.equal(bio("President & Co-Founder @studio"), "Self-reported team");
  assert.equal(bio("Research @studio, prev @elsewhere"), "Self-reported team");
  assert.equal(bio("Former engineer at @studio"), "Former team");
  assert.equal(bio("I work at @studio; not affiliated with @studio"), "Unknown");
  assert.equal(bio("Research @studioHQ"), "Unknown");
  assert.equal(bio("Big fan of @studio"), "Unknown");
  assert.equal(connection({ text: "Research @studio" }, "studio").label, "Unknown");
});
test("profile roles generalize across companies and preserve the original evidence", () => {
  for (const [company, evidence, label] of [
    ["Epochal", "Co-Founder & CEO of @epochal", "Self-reported team"],
    ["ComfyUI", "CEO/Cofounder at @ComfyUI", "Self-reported team"],
    ["Reflection_AI", "Co-Founder, President, @reflection_ai", "Self-reported team"],
    ["GoogleDeepMind", "Staff Research Scientist @GoogleDeepMind", "Self-reported team"],
    ["render", "Head of DX @render", "Self-reported team"],
    ["Studio", "@Studio product manager", "Self-reported team"],
    ["studio", "previously: principal engineer @Studio", "Former team"],
    ["studio", "Former Sr. Designer @Studio", "Former team"],
    ["elevenlabs", "Co-Founder & Research at ElevenLabs (@elevenlabs)", "Self-reported team"],
    ["studio", "ex-CTO @studio", "Former team"],
    ["krea_ai", "Creative Partner @krea_ai", "Creative partner"],
    ["studio", "Helping build @studio", "Project contributor"],
    ["studio", "Angel investor in @Studio", "Self-reported investor"],
  ]) {
    const author = { description: `Maker • ${evidence} | NYC` };
    assert.deepEqual(connection({ author }, company), { source: "Profile", evidence, label });
  }
});
test("quotes require direct role claims, preserve uncertainty and separate contributors from employees", () => {
  for (const [text, label] of [
    ["I’m a founding engineer at @Studio.", "Self-reported team"],
    ["I work on product at @studio", "Self-reported team"],
    ["I helped build @studio!", "Project contributor"],
    ["I’m not affiliated with @studio.", "Denies affiliation"],
    ["I’m an ambassador for @studio", "Self-reported ambassador"],
    ["#ad — @studio", "Disclosed partnership"],
  ]) {
    assert.deepEqual(connection({ text }, "Studio"), { source: "Quote", evidence: text, label });
  }
  for (const text of [
    "CEO at @studio",
    "Building @studio",
    "We should hire the team at @studio",
    "They said “I work for @studio”",
    "I’m a fan of @studio",
    "I work on a plugin for @studio",
    "I helped build @studio_clone",
    "I work for @studio?",
  ]) assert.equal(connection({ text }, "studio").label, "Unknown", text);
  const author = { description: "Engineer at @studio" };
  assert.equal(connection({ author, text: "I’m not affiliated with @Studio" }, "studio").label, "Unknown");
});
test("bios reject implied relationships, quoted speech and unrelated organizations", () => {
  for (const description of [
    "Fan & founder @studio",
    "Building with @studio",
    "Head of design at @studioteam",
    "Former customer @studio",
    "CEO @other & @studio",
    "Seeking work at @studio",
    "Not an engineer at @studio",
    "Aspiring founder @studio",
    "Founder of a plugin for @studio",
    "CEO | @studio",
    "CEO @studio | Former CEO @studio",
    "I work at @studio | no affiliation with @studio",
    "Founder of Other (@studio)",
    "Someone said: I work at @studio",
    "Engineer at @studio.example",
  ]) assert.equal(connection({ author: { description } }, "studio").label, "Unknown", description);
});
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
  assert.equal(report.checks[later].parentCheck, "direct");
  assert.equal((await verifyLinks(id, [later], async (key) =>
    key === id ? root : { ...q, replying_to_status: id })).quotes.length, 1);
  for (const extra of [{ replying_to_status: id, quote: undefined }, { retweet: root }]) {
    await assert.rejects(verifyLinks(id, [later], async (key) =>
      key === id ? root : { ...q, ...extra }), /No direct quotes/);
  }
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
