import { organizations } from "./organizations.mjs";
import { roleSources } from "./roles.mjs";
import { postMedia } from "../lib/media.mjs";
import { postMillis, elapsedSeconds, launchQuotes } from "../lib/post-time.mjs";
import { repostMix } from "../lib/reposts.mjs";

// A stale replay link with no early evidence returns to the breakdown.
// Repost accounts have no timestamps and belong only in the archive.
export function libraryReport(item, mode) {
  if (!item) return null;
  if (mode === "sample" && (item.quotes.length || repostMix(item).count))
    return { ...item, snapshotOnly: true };
  if (mode !== "replay") return null;
  const quotes = launchQuotes(item);
  return quotes.length ? { ...item, quotes, reposters: [] } : null;
}

// Public links only. Ignore model-written handles, metrics, relationship claims and timestamps.
export function postLink(value) {
  const match =
    /^(?:https:\/\/)?(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d{15,20})\/?(?:[?#].*)?$/i.exec(
      value.trim(),
    );
  return (
    match && { handle: match[1], id: match[2], url: "https://x.com/" + match[1] + "/status/" + match[2] }
  );
}
export function launchWindow(id, minutes = 25) {
  const start = postMillis(id);
  const end = start + minutes * 60000;
  const query = `quoted_tweet_id:${id} since_time:${Math.floor(start / 1000)} until_time:${Math.floor(end / 1000) + 1}`;
  return {
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    url: "https://x.com/search?q=" + encodeURIComponent(query) + "&f=live",
  };
}
// X search returns recent matches first. Include the boundary second when
// looking further back, since multiple authors can post in the same second.
export function earlierWindow(id, quotes) {
  const first = quotes.find(q => postMillis(q.id) > postMillis(id));
  if (!first) return null;
  const elapsed = postMillis(first.id) - postMillis(id);
  if (elapsed >= 1500000) return null;
  return launchWindow(id, elapsed / 60000);
}
export function quoteBatch(value, original, existing = []) {
  const ids = new Map();
  const links = /(?:^|[\s([<>"'\x60])(?:https:\/\/)?(?:www\.)?(?:x|twitter)\.com\/\w{1,15}\/status\/(\d{15,20})(?!\w)/gi;
  for (const [url, id] of value.matchAll(links))
    if (id !== original) ids.set(id, "https://" + url.slice(url.search(/(?:x|twitter)\.com\//i)));
  const found = ids.size;
  for (const quote of existing) ids.delete(quote.id);
  if (found && !ids.size) throw Error("These posts are already in the replay. Paste new quote links.");
  if (!ids.size) throw Error("Paste direct X quote links from Grok or X.");
  // X search usually returns newest first. Prioritize earlier IDs before the page limit.
  const sorted = [...ids.keys()].sort((a, b) => Number(BigInt(a) - BigInt(b)));
  const rest = sorted.slice(25).map((id) => ids.get(id));
  return { ids: sorted.slice(0, 25), remaining: rest.length, rest, known: found - ids.size };
}
export function quoteIds(value, original) {
  const batch = quoteBatch(value, original);
  if (batch.remaining) throw Error("Check up to 25 unique links at a time.");
  return batch.ids;
}

export function extendReplay(base, result) {
  if (base.launch.id !== result.launch.id ||
      base.launch.handle.toLowerCase() !== result.launch.handle.toLowerCase())
    throw Error("The verified launch author has changed. Check the original post.");
  const posts = new Map(base.quotes.map((q) => [q.id, q]));
  const evidence = new Map(base.verifiedEarly || []);
  const checks = { ...base.checks };
  for (const q of result.quotes) {
    if (q.quotedId !== base.launch.id) throw Error("Quote belongs to another launch.");
    if (posts.has(q.id)) continue;
    posts.set(q.id, q);
    const ms = postMillis(q.id) - postMillis(base.launch.id);
    if (result.checks?.[q.id]?.parentCheck === "direct" && ms >= 0 && ms <= 1500000)
      evidence.set(q.id, q.handle);
    if (result.checks?.[q.id]) checks[q.id] = result.checks[q.id];
  }
  return {
    ...base,
    ...(evidence.size ? { verifiedEarly: [...evidence].sort(([a], [b]) => Number(BigInt(a) - BigInt(b))) } : {}),
    checks,
    added: (base.added || 0) + posts.size - base.quotes.length,
    avatars: { ...base.avatars, ...result.avatars },
    poster: result.poster || base.poster,
    video: result.video || base.video,
    quotes: [...posts.values()].sort((a, b) => a.delay - b.delay || a.id.localeCompare(b.id)),
  };
}

// Public, reviewed directories shared by replay snapshots and live verification.
const organizationIndex = new Map();
const launchIndex = new Map();
for (const org of organizations) {
  for (const handle of org.accounts) organizationIndex.set(handle.toLowerCase(), org);
  for (const { id, author } of org.launches || []) launchIndex.set(id, { author, org });
}

const roleIndex = new Map();
for (const { company, source, url, people } of roleSources) {
  for (const [handle, name, label] of people) {
    roleIndex.set((company + "/" + handle).toLowerCase(), { name, label, source, url });
  }
}

// Announcements on personal accounts do not turn every post by that person
// into an announcement for the same organization.
export function organizationFor(launch, bio) {
  const author = launch.handle.toLowerCase();
  const entry = launchIndex.get(launch.id);
  if (entry?.author.toLowerCase() === author) return entry.org.handle;
  const official = organizationIndex.get(author);
  if (official) return official.handle;

  // For a new founder-led launch require BOTH a company role in the author's
  // bio and the same exact @handle in the original post. Never infer ownership
  // from a brand-like name, a quote, or a single mention.
  if (typeof bio === "string" && launch.body) {
    const candidates = new Map();
    for (const [, handle] of launch.body.matchAll(/(?:^|[^\w@/])@(\w{1,15})(?!\w)/g)) {
      const key = handle.toLowerCase();
      if (key === author || candidates.has(key)) continue;
      const claim = connection({ author: { description: bio } }, handle);
      if (claim.label === "Self-reported team" && /\b(?:founder|cofounder|CEO)\b/i.test(claim.evidence))
        candidates.set(key, organizationIndex.get(key)?.handle || handle);
    }
    if (candidates.size === 1) return candidates.values().next().value;
  }
  return launch.handle;
}

export function reviewedConnection(company, handle, name) {
  if (!company || !handle) return;
  const account = handle.toLowerCase();
  const org = organizationIndex.get(company.toLowerCase());
  if (org && organizationIndex.get(account) === org)
    return {
      label: "Official account",
      companyName: org.name,
      source: org.source,
      url: org.url,
    };
  const key = (org?.handle || company).toLowerCase() + "/" + account;
  const role = roleIndex.get(key);
  if (role && typeof name === "string" && role.name.toLowerCase() === name.trim().toLowerCase())
    return { label: role.label, source: role.source, url: role.url };
}

// A bio can be a list of positions. A quote can describe somebody else's job,
// so require a first-person statement there, except for explicit disclosures.
const teamFunction = /^(?:engineering|research|design|product|devrel|developer relations|product design)$/i;
function isTeamRole(title) {
  const position = title.replace(/^(?:senior|sr\.?|staff|principal|lead|founding|chief) /i, "");
  return (
    /^(?:(?:co[- ]?)?founder|CEO|CTO|CFO|COO|CMO|CPO|president|employee)$/i.test(title) ||
    /^(?:head|director|VP) of (?:research|engineering|product|design|DX|growth|marketing|sales|partnerships|developer relations)$/i.test(title) ||
    /^(?:growth|engineering|design|research|product|software) lead$/i.test(title) ||
    /^(?:software |research |ML |AI |product |design )?(?:engineer|scientist|designer)$/i.test(position) ||
    /^(?:researcher|product manager|developer advocate)$/i.test(position)
  );
}

function roleClaim(prefix, profile) {
  if (/^(?:(?:I am |I['’]m )?not affiliated|(?:I have )?no affiliation) with$/i.test(prefix))
    return "Denies affiliation";
  if (/^(?:paid partnership with|sponsored by|#?ad [–—-])$/i.test(prefix)) return "Disclosed partnership";
  if (/^I work (?:on (?:product|design|research|engineering) )?(?:at|for)$/i.test(prefix))
    return "Self-reported team";
  if (/^I (?:helped build|worked on|contributed to)$/i.test(prefix)) return "Project contributor";

  const firstPerson = /^I(?: am|['’]m) (?:an? )?/i;
  const role = prefix.replace(firstPerson, "");
  if (/^(?:angel )?investor (?:in|at)$/i.test(role)) return "Self-reported investor";
  if (/^(?:brand )?ambassador(?: at| for)?$/i.test(role)) return "Self-reported ambassador";
  if (!profile && role === prefix) return;
  if (/^creative partner(?: at| for| with)?$/i.test(role)) return "Creative partner";
  if (/^(?:helping build|building|contributing to|(?:code |model )?post[- ]training)$/i.test(role))
    return "Project contributor";
  if (profile && /^(?:previously at|I used to work (?:at|for))$/i.test(prefix)) return "Former team";

  const former = /^(?:former(?:ly)? |previously:? |ex[- ])/i;
  const titles = role.replace(former, "").replace(/(?: at| of|,)$/i, "").split(/\s*(?:&|,|\/)\s*| and /i);
  if (titles.every((t) => isTeamRole(t) || (profile && teamFunction.test(t))))
    return former.test(role) ? "Former team" : "Self-reported team";
}

function textClaim(evidence, company, profile) {
  const text = evidence.replace(/\s+/g, " ").replace(/[.!]$/, "");
  const org = organizationIndex.get(company);
  const matches = (handle) => handle.toLowerCase() === company ||
    (org && organizationIndex.get(handle.toLowerCase()) === org);
  const match = /^(.+?) @(\w{1,15})$/.exec(text);
  if (match && matches(match[2])) return roleClaim(match[1], profile);
  if (profile) {
    const reverse = /^@(\w{1,15}) (.+)$/.exec(text);
    if (reverse && matches(reverse[1]) && isTeamRole(reverse[2]))
      return "Self-reported team";
    // “Founder at Example (@example)” is explicit only when both identifiers agree.
    const named = /^(.+?) (\w{1,15}) \(@(\w{1,15})\)$/.exec(text);
    if (named && named[2].toLowerCase() === named[3].toLowerCase() && matches(named[3]))
      return roleClaim(named[1], profile);
  }
}

export function connection(post, company) {
  const unknown = { label: "Unknown", source: "", evidence: "" };
  if (typeof company !== "string" || !/^\w{1,15}$/.test(company)) return unknown;
  const reviewed = reviewedConnection(company, post.author?.screen_name, post.author?.name);
  if (reviewed?.label === "Official account") return reviewed;
  const claims = [];
  for (const [source, body] of [
    ["Profile", post.author?.description],
    ["Quote", post.text],
  ]) {
    if (typeof body !== "string") continue;
    const profile = source === "Profile";
    const clauses = profile
      ? body.split(/[\n|;·•]|(?<!\bsr)\.\s+|,\s+(?=prev(?:iously)?\b|former\b|ex-)/i)
      : body.split(/[\n|]/);
    for (const clause of clauses) {
      const evidence = clause.trim();
      const label = textClaim(evidence, company.toLowerCase(), profile);
      if (label) claims.push({ label, source, evidence });
    }
  }
  if (new Set(claims.map((c) => c.label)).size > 1) return unknown;
  if (reviewed && (!claims.length || claims[0].label === "Self-reported team")) return reviewed;
  if (claims.length) return claims[0];
  return unknown;
}

// An archive may store a reviewed excerpt without retaining the full bio.
// Preserve those disclosures. A "bio checked" flag is never itself evidence.
export function enrichReplay(item) {
  item.company = organizationFor(item.launch, item.profiles?.[item.launch.handle]);
  for (const quote of item.quotes) {
    const saved = item.checks?.[quote.id]?.disclosure;
    if (saved && saved.label !== "Self-reported team") continue;
    const proof = connection({
      author: { screen_name: quote.handle, name: quote.name, description: item.profiles?.[quote.handle] },
      text: quote.body,
    }, item.company);
    if (proof.label !== "Unknown" && (!saved || proof.url)) quote.connection = proof;
  }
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
  const record = (t) => ({
    id: t.id,
    handle: t.author.screen_name,
    name: String(t.author.name || t.author.screen_name),
    body: t.text || "",
  });
  const root = record(launch);
  const target = company || organizationFor(root, launch.author.description);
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
  const checks = Object.create(null);
  for (const id of ids) {
    progress(quotes.length + rejected.length + 1, ids.length);
    try {
      const t = await read(id);
      if (
        !valid(t) ||
        t.id !== id ||
        t.quote?.id !== original || t.replying_to_status || t.retweet || t.reposted_by ||
        (launch.author.id && t.author.id === launch.author.id) ||
        t.author.screen_name.toLowerCase() === root.handle.toLowerCase() ||
        postMillis(id) < postMillis(original)
      ) {
        rejected.push(id);
        continue;
      }
      const metric = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : null);
      checks[id] = { parentCheck: "direct", bioChecked: !!t.author.description?.trim() };
      quotes.push({
        ...record(t),
        quotedId: original,
        delay: elapsedSeconds(id, original),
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
    ...postMedia(launch),
    launch: {
      ...root,
      title: root.name + " on X",
      createdAt: new Date(postMillis(original)).toISOString(),
      views: launch.views,
      likes: launch.likes,
      quoteCount: launch.quotes,
      repostCount: launch.reposts ?? launch.retweets,
    },
    quotes,
    avatars,
    rejected,
    checks,
    checked: true,
    company: target,
  };
}
