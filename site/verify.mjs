// Public links only. Ignore model-written handles, metrics, relationship claims and timestamps.
export function postLink(value) {
  const match =
    /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d{15,20})\/?(?:[?#].*)?$/i.exec(
      value.trim(),
    );
  return (
    match && { handle: match[1], id: match[2], url: "https://x.com/" + match[1] + "/status/" + match[2] }
  );
}
export function quoteIds(value, original) {
  const urls =
    value.match(/https:\/\/(?:www\.)?(?:x|twitter)\.com\/\w{1,15}\/status\/\d{15,20}(?![\w])/gi) || [];
  const ids = [...new Set(urls.map((url) => postLink(url).id).filter((id) => id !== original))];
  if (!ids.length) throw Error("Paste direct X quote links from Grok or X.");
  if (ids.length > 25) throw Error("Check up to 25 unique links at a time.");
  return ids;
}
export function connection(post, company) {
  const unknown = { label: "Unknown", source: "", evidence: "" };
  if (!/^\w{1,15}$/.test(company)) return unknown;
  const claims = [];
  for (const [source, body] of [
    ["Profile", post.author?.description],
    ["Quote", post.text],
  ]) {
    if (typeof body !== "string") continue;
    for (const line of body.split(/[\n|]/)) {
      const text = line.trim();
      const rules = [
        ["Denies affiliation", "(?:I am |I'm |I’m )?not affiliated with "],
        ["Disclosed partnership", "(?:paid partnership with |sponsored by |ad [–—-] )"],
        ["Self-reported investor", "(?:angel )?investor (?:in|at) "],
        ["Self-reported ambassador", "(?:brand )?ambassador (?:at |for )?"],
        [
          "Self-reported team",
          "(?:I work at |(?:co[- ]?)?founder (?:at |of )?|(?:CEO|CTO|engineer|designer|employee) (?:at |of )?)",
        ],
      ];
      for (const [label, prefix] of rules) {
        if (new RegExp("^" + prefix + "@" + company + "[.!]?$", "i").test(text))
          claims.push({ label, source, evidence: text });
      }
    }
  }
  if (new Set(claims.map((c) => c.label)).size === 1) return claims[0];
  return unknown;
}
export async function verifyLinks(original, ids, read, progress = () => {}, company = "") {
  if (company && !/^\w{1,15}$/.test(company)) throw Error("Check the company handle.");
  const launch = await read(original);
  const valid = (t) =>
    typeof t?.author?.screen_name === "string" &&
    /^\w{1,15}$/.test(t.author.screen_name) &&
    typeof t.text === "string";
  if (!valid(launch) || launch.id !== original)
    throw Error("The launch could not be verified. Check its URL or try again later.");
  const when = (id) => Number(BigInt(id) >> 22n) + 1288834974657;
  const record = (t) => ({
    id: t.id,
    handle: t.author.screen_name,
    name: String(t.author.name || t.author.screen_name),
    body: t.text || "",
  });
  const root = record(launch);
  const target = company || root.handle;
  const avatars = Object.create(null);
  function photo(t) {
    const url = t.author.avatar_url;
    if (
      typeof url === "string" &&
      /^https:\/\/pbs\.twimg\.com\/profile_images\/[\w/-]+\.(png|jpe?g)$/.test(url)
    )
      avatars[t.author.screen_name] = url;
  }
  photo(launch);
  const quotes = [],
    rejected = [];
  for (const id of ids) {
    progress(quotes.length + rejected.length + 1, ids.length);
    try {
      const t = await read(id);
      if (
        !valid(t) ||
        t.id !== id ||
        t.quote?.id !== original ||
        (launch.author.id && t.author.id === launch.author.id) ||
        t.author.screen_name.toLowerCase() === root.handle.toLowerCase() ||
        when(id) < when(original)
      ) {
        rejected.push(id);
        continue;
      }
      const metric = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : null);
      quotes.push({
        ...record(t),
        quotedId: original,
        delay: Math.floor((when(id) - when(original)) / 1000),
        views: metric(t.views),
        likes: metric(t.likes),
        followers: metric(t.author.followers),
        connection: connection(t, target),
      });
      photo(t);
    } catch (error) {
      if (error.name === "AbortError" || error.stop) throw error;
      rejected.push(id);
    }
  }
  if (!quotes.length)
    throw Error(
      "No direct quotes verified. Links may be unavailable, unrelated, or from the launch account.",
    );
  quotes.sort((a, b) => a.delay - b.delay);
  return {
    launch: {
      ...root,
      title: root.name + " on X",
      createdAt: new Date(when(original)).toISOString(),
      views: launch.views,
      likes: launch.likes,
      quoteCount: launch.quotes,
    },
    quotes,
    avatars,
    rejected,
    checked: true,
    company: target,
  };
}
