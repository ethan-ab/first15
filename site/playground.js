const gallery = JSON.parse(document.getElementById("catalog").textContent);
gallery.forEach(enrichReplay);
const host = document.getElementById("playground");
const blank = host.cloneNode(true);
// Keep pasted answers and additions in this tab only. Never persist them to the shared catalog.
const drafts = new Map();
const expanded = new Map();
let playOnArrival = "";
const repo = "https://github.com/ethan-ab/launchreplay";
const archive = "https://kuchi.kalarislabs.com/videos";
const el = (s) => host.querySelector(s);
const escapeHtml = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const dateLabel = (date) =>
  new Date(date).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const runtime = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const number = (n) => n.toLocaleString("en-US");
const external = 'target="_blank" rel="noopener noreferrer"';
const actions = `<a class="github" href="${repo}" ${external}>GitHub<span aria-hidden="true">↗</span></a>
<button id="analyze" class="boxed">+ Analyze<span> a launch</span></button>`;
const collections = new Map([
  ["#videos", "Videos"],
  ["#funding", "Funding"],
  ["#replays", "Quote replay"],
  ["#gaps", "Missing early data"],
  ["#reposts", "Repost accounts"],
  ["#disclosures", "Affiliations"],
]);
const disclosureCount = (s) => s.quotes.filter((q) => {
  const proof = q.connection || s.checks[q.id]?.disclosure;
  return hasAffiliation(proof?.label);
}).length;
let active,
  localReport,
  query = "",
  order = "featured",
  filter = collections.get(location.hash) || "All",
  returnY = 0,
  lastCard;
const startDate = "2026-09-21",
  asOf = "2026-12-21";
const recent = (s) => s.launch.createdAt >= startDate && s.launch.createdAt.slice(0, 10) <= asOf;
const periods = {
  "Last 3 months": recent,
  December: (s) => s.launch.createdAt.startsWith("2026-12"),
  November: (s) => s.launch.createdAt.startsWith("2026-11"),
  October: (s) => s.launch.createdAt.startsWith("2026-10"),
  September: (s) => s.launch.createdAt.startsWith("2026-09"),
  "All dates": () => true,
};
const rangeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", year: "numeric",
});
const periodLabels = new Map();
function periodLabel(name) {
  if (!periodLabels.has(name)) {
    const dates = gallery.filter(periods[name]).map((s) => s.launch.createdAt.slice(0, 10)).sort();
    periodLabels.set(name, dates.length
      ? rangeFormat.formatRange(new Date(dates[0]), new Date(dates.at(-1)))
      : name);
  }
  return periodLabels.get(name);
}
let period = location.hash === "#funding" ? "December" : location.hash === "#gaps" ? "All dates" : "Last 3 months",
  page = 0;
const pageSize = 36;
const filters = {
  All: () => true,
  Funding: (s) => s.funding === true,
  Videos: (s) => isClip(s.video) && !isGif(s),
  "Quote replay": (s) => launchQuotes(s).length > 0,
  "Missing early data": (s) => !!s.review && !launchQuotes(s).length,
  "Repost accounts": (s) => !!s.reposters?.length && repostMix(s).people.length > 0,
  Affiliations: (s) => disclosureCount(s) > 0,
  "Under 30s": (s) => s.seconds > 0 && s.seconds < 30,
  "30–60s": (s) => s.seconds >= 30 && s.seconds <= 60,
  "Over 60s": (s) => s.seconds > 60,
  "Quote counts": (s) => s.launch.quoteCount != null,
};
const picked = [
  "2134967586010054736",
  "2132557293476823050",
  "2132534213522149429",
  "2130372794101932270",
  "2130790323647631450",
  "2130347348953845824",
  "2113661506634305834",
  "2112567020353102324",
  "2131136827193229591",
  "2132582066567123369",
  "2132520998893129946",
  "2120206365759094857",
]
  .map((id) => gallery.find((s) => s.launch.id === id))
  .filter(Boolean);
const recency = (a, b) => b.launch.createdAt.localeCompare(a.launch.createdAt);
const featured = [...picked, ...gallery.filter((s) => !picked.includes(s)).sort(recency)];
const sorters = {
  latest: recency,
  views: (a, b) => b.launch.views - a.launch.views,
  quotes: (a, b) => b.launch.quoteCount - a.launch.quoteCount,
  rate: (a, b) => b.launch.quoteCount / b.launch.views - a.launch.quoteCount / a.launch.views,
};
const sources = {
  fx:
    'X via <a href="https://github.com/FxEmbed/FxEmbed/wiki/Status-Fetch-API" ' +
    external +
    ">FxTwitter ↗</a>",
  gridd:
    '<a href="https://gridd.agency/launches" ' +
    external +
    '>Gridd ↗</a> (<a href="https://creativecommons.org/licenses/by/4.0/" ' +
    external +
    ">CC BY 4.0</a>, filtered and reanalyzed)",
  doomers: '<a href="https://doomers.ai/launches" ' + external + ">Doomers AI ↗</a>",
  animatiq: '<a href="https://animatiq.ai/launch-directory" ' + external + ">animatiQ ↗</a>",
};
function captureText({ capturedAt, snapshot }) {
  if (capturedAt) return `Metrics from ${sources.fx}, captured ${dateLabel(capturedAt)}`;
  return snapshot ? "Metrics captured " + dateLabel(snapshot) : "Older metrics, capture date unknown";
}
const isGif = (item) => item.video?.includes("/tweet_video/");
function thumbnail(item) {
  const excerpt = item.launch.body?.replace(/https?:\/\/\S+/g, "").trim() || item.launch.title;
  const text = `<div class="postThumb"><span>@${item.launch.handle}</span><strong>${escapeHtml(excerpt)}</strong></div>`;
  const inner = item.poster
    ? `<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${item.poster}"><template>${text}</template>`
    : text;
  const badge = isGif(item) ? "GIF" : item.seconds ? runtime(item.seconds) : "";
  return `<div class="frame">${inner}${badge ? `<span class="runtime">${badge}</span>` : ""}</div>`;
}
const unavailable = '<span role="status">Video unavailable here</span>';
function launchLink(item, url, lookup = false) {
  const action = lookup
    ? `<button class="lookupVideo boxed" aria-live="polite">${item.video ? "Retry" : "Look up"} video via FxTwitter</button>`
    : item.video ? unavailable : "";
  return `<div class="mediaPreview">${thumbnail(item)}${action}
    <a class="watch" href="${url}" ${external}>${item.video || item.seconds || item.poster?.includes("_video_thumb/") ? "Watch" : "Open"} on ${item.slug ? "Kuchi" : "X"} ↗</a></div>`;
}
function launchMedia(item, url) {
  if (!item.video) {
    const lookup = !item.poster || item.seconds > 0 || item.poster.includes("_video_thumb/");
    return launchLink(item, url, lookup);
  }
  const attrs = `class="launchVideo" playsinline poster="${item.poster}" src="${item.video}"`;
  if (!isGif(item))
    return `<video ${attrs} controls preload="metadata" aria-label="${escapeHtml(item.launch.title)}"></video>`;
  return `<button class="gifToggle" aria-label="Play animation">
    <video ${attrs} muted loop preload="none" aria-hidden="true"></video><span class="runtime">GIF</span>
  </button>`;
}
async function readPost(id, controller) {
  const { signal } = controller;
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("https://api.fxtwitter.com/status/" + id, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    });
    if (!response.ok) {
      if (response.status === 429 || response.status >= 500)
        throw Object.assign(Error("Verification service busy. Try again later."), { stop: true });
      throw Error("Post unavailable. Check the original link.");
    }
    return (await response.json()).tweet;
  } finally {
    clearTimeout(timeout);
  }
}
function setupLookup(item, url) {
  const button = el(".lookupVideo");
  if (!button) return;
  const { id } = item.launch;
  const hash = location.hash;
  const dialog = button.closest("dialog");
  const current = () => button.isConnected && location.hash === hash && (!dialog || dialog.open);
  button.onclick = async () => {
    if (button.disabled || !current()) return;
    button.disabled = true;
    button.textContent = "Looking up video…";
    const controller = new AbortController();
    const cancel = () => controller.abort();
    dialog?.addEventListener("close", cancel, { once: true });
    window.addEventListener("hashchange", cancel, { once: true });
    let media;
    try {
      const tweet = await readPost(id, controller);
      if (tweet?.id === id && !controller.signal.aborted) media = postMedia(tweet);
    } catch {
      // The external source remains available if the lookup fails.
    } finally {
      dialog?.removeEventListener("close", cancel);
      window.removeEventListener("hashchange", cancel);
    }
    if (!current()) return;
    if (!media?.video) {
      button.outerHTML = unavailable;
      return;
    }
    const found = { ...item, poster: item.slug ? item.poster : media.poster, video: media.video };
    button.closest(".mediaPreview").outerHTML = launchMedia(found, url);
    setupPlayer(found, url, false);
  };
}
function setupPlayer(item, url, canRetry = true) {
  const player = el(".launchVideo");
  if (!player) return setupLookup(item, url);
  const toggle = el(".gifToggle");
  player.onerror = () => {
    if (player.isConnected === false) return;
    const retry = canRetry && !toggle;
    (toggle || player).outerHTML = launchLink(item, url, retry);
    if (retry) setupLookup(item, url);
  };
  if (!toggle) return;
  const play = () => player.play().catch(() => {}); // Autoplay may require a user gesture.
  player.onplay = () => toggle.setAttribute("aria-label", "Pause animation");
  player.onpause = () => toggle.setAttribute("aria-label", "Play animation");
  toggle.onclick = () => player.paused ? play() : player.pause();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) play();
}
function launchAvatar(item) {
  const src = item.avatars?.[item.launch.handle];
  return src ? `<img class="launchAvatar" src="${escapeHtml(src)}" width="20" height="20" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : "";
}
function card(item) {
  const { launch: l, quotes } = item;
  const count = disclosureCount(item);
  const early = launchQuotes(item).length;
  const badge = early ? (count ? count + (count === 1 ? " affiliation" : " affiliations") :
    early + " in 25m") : "Early data unavailable";
  return `<a href="#launch/${l.id}" class="launchCard">
 ${thumbnail(item)}<h2>${escapeHtml(l.title)}</h2>
 <div class="byline">${launchAvatar(item)}@${l.handle} · ${dateLabel(l.createdAt)} ${quotes.length || item.review ? '<span class="replayFlag' + (early ? '' : ' unavailable') + '">' + badge + '</span>' : ""}</div>
 <div class="numbers">${compact.format(l.views)} views <span>·</span> ${l.quoteCount != null ? number(l.quoteCount) + " quotes <span>·</span> " : ""}${compact.format(l.likes)} likes</div></a>`;
}
function updateLibrary(reset = true) {
  if (reset) page = 0;
  const term = query.trim().toLowerCase().replace(/^@/, "");
  const results = featured.map((item) => expanded.get(item.launch.id) || item).filter(
    (s) =>
      periods[period](s) &&
      filters[filter](s) &&
      (!["rate", "quotes"].includes(order) || s.launch.quoteCount != null) &&
      [s.launch.title, s.launch.handle, s.launch.name, s.take || ""].some((v) =>
        v.toLowerCase().includes(term),
      ),
  );
  if (order !== "featured") results.sort(sorters[order]);
  const pages = Math.ceil(results.length / pageSize);
  el("#total").textContent = number(results.length);
  const filterSelect = el("#filter");
  if (filterSelect.value !== filter) {
    filterSelect.value = filter;
    syncPicker(filterSelect);
  }
  el("#cards").innerHTML = results
    .slice(page * pageSize, (page + 1) * pageSize)
    .map(card)
    .join("");
  el("#empty").hidden = !!results.length;
  el("#pager").hidden = pages < 2;
  el("#prev").disabled = !page;
  el("#next").disabled = page >= pages - 1;
  el("#pageNo").textContent = `Page ${page + 1} of ${pages}`;
  el("#rangeInfo").textContent = periodLabel(period) +
    (["quotes", "rate"].includes(order) ? " · With quote counts" : "");
  host
    .querySelectorAll(".filters button")
    .forEach((button) => button.setAttribute("aria-pressed", button.textContent === filter));
}
function library() {
  document.title = "LaunchReplay — Launch library";
  el(".library").innerHTML = `<div class="toolbar">
 <div><h1>Launch library <span id="total" aria-live="polite"></span></h1><div id="rangeInfo"></div></div>
 <div class="tools">
 <div class="searchField"><input type="search" aria-label="Search launches or handles" id="search" placeholder="Search">
 <button type="button" class="clearSearch" aria-label="Clear search"></button></div>
 <div class="picker filterPicker"><select id="filter" aria-label="Filter launches">${Object.keys(filters)
   .map((label) => `<option value="${label}">${label === "All" ? "All launches" : label}</option>`)
   .join("")}</select></div>
 <div class="picker"><select id="period" aria-label="Period">${Object.keys(periods)
   .map((p) => `<option>${p}</option>`)
   .join("")}</select></div>
 <div class="picker"><select id="sort" aria-label="Sort launches">
 <option value="featured">Featured</option><option value="latest">Newest first</option>
 <option value="views">Most views</option><option value="quotes">Most quotes</option>
 <option value="rate">Top quote rate</option></select></div></div></div>
 <div class="filters" role="group" aria-label="Filter launches">${Object.keys(filters)
   .map((label) => `<button>${label}</button>`)
   .join("")}</div>
 <div id="cards"></div>
 <div id="pager"><button class="boxed" id="prev">← Previous</button><span id="pageNo"></span><button class="boxed" id="next">Next →</button></div>
 <div id="empty" hidden>No matches. <button class="boxed" id="clear">Reset filters</button></div>
 <footer>Launch data from ${sources.gridd}, ${sources.doomers}, ${sources.animatiq}, <a href="${archive}" ${external}>Kuchi ↗</a> and X. Open a launch to see when its metrics were captured. Replays show sampled quotes and may miss earlier posts. <a href="./launch-audit.csv" download>Download the launch audit (CSV)</a></footer>`;
  el("#period").value = period;
  el("#sort").value = order;
  installPickers(active.signal);
  installSearch(el("#search"), el(".clearSearch"));
  el("#search").value = query;
  el("#search").oninput = (e) => {
    query = e.target.value;
    updateLibrary();
  };
  el("#period").onchange = (e) => {
    period = e.target.value;
    if (location.hash === "#december") history.replaceState(null, "", "#library");
    updateLibrary();
  };
  el("#sort").onchange = (e) => {
    order = e.target.value;
    updateLibrary();
  };
  for (const [id, delta] of [
    ["#prev", -1],
    ["#next", 1],
  ])
    el(id).onclick = () => {
      page += delta;
      updateLibrary(false);
      window.scrollTo(0, 0);
      el(".launchCard").focus({ preventScroll: true });
    };
  function applyFilter(value) {
    filter = value;
    const hash = [...collections].find(([, label]) => label === filter)?.[0];
    if (hash || collections.has(location.hash) || location.hash === "#december") history.replaceState(null, "", hash || "#library");
    updateLibrary();
  }
  el("#filter").onchange = (event) => applyFilter(event.target.value);
  host.querySelectorAll(".filters button").forEach((button) => {
    button.onclick = () => applyFilter(button.textContent);
  });
  el("#clear").onclick = () => {
    filter = "All";
    if (collections.has(location.hash) || location.hash === "#december") history.replaceState(null, "", "#library");
    query = el("#search").value = "";
    period = el("#period").value = "Last 3 months";
    order = el("#sort").value = "featured";
    syncPicker(el("#period"));
    syncPicker(el("#sort"));
    updateLibrary();
    el("#search").focus();
  };
  el("#cards").onclick = (e) => {
    const a = e.target.closest("a");
    if (a) {
      lastCard = a.hash;
      returnY = window.scrollY;
    }
  };
  updateLibrary(false);
}
const metrics = [
  ["Quotes", (s) => s.launch.quoteCount],
  ["Reposts", (s) => s.reposts],
  ["Replies", (s) => s.replies],
  ["Likes", (s) => s.launch.likes],
  ["Bookmarks", (s) => s.bookmarks],
];
// Counts keep growing. Rank only launches with a recorded capture time.
const dated = gallery.filter((s) => s.capturedAt);
const benchmarkGroups = [dated.filter(recent), dated];
const rateTables = benchmarkGroups.map((group) =>
  metrics.map(([label, value]) => {
    const sorted = group
      .filter((s) => value(s) != null)
      .map((s) => ({ item: s, rate: (10000 * value(s)) / s.launch.views }))
      .sort((a, b) => a.rate - b.rate);
    return { label, value, sorted };
  }),
);
function stats(item) {
  const tables = rateTables[recent(item) ? 0 : 1];
  return tables
    .filter((t) => t.value(item) != null)
    .map(({ label, value, sorted }) => {
      // Adding verified quotes creates a new replay, but the launch snapshot stays the same.
      const peers = sorted.filter((r) => r.item.launch.id !== item.launch.id);
      const mid = (peers.length - 1) / 2;
      const median = (peers[Math.floor(mid)]?.rate + peers[Math.ceil(mid)]?.rate) / 2;
      const rate = (10000 * value(item)) / item.launch.views;
      const rank = 1 + peers.filter((r) => r.rate > rate).length;
      return { label, total: value(item), count: peers.length + 1, rate, median, rank };
    });
}
function rankText(item, { label, rank, count }) {
  if (!item.capturedAt) return "Not ranked. These older counts have no confirmed capture date.";
  return `#${number(rank)} of ${number(count)} by ${label.toLowerCase()} per view${recent(item) ? " in the three-month sample" : ""}.`;
}
const rateText = (n) => (n > 0 && n < 0.1 ? "&lt;0.1" : n.toFixed(1));
function benchmark({ label, total, rate, median }) {
  const scale = Math.max(rate, median, 1e-8);
  return `<div class="metricRow"><span>${label}</span><span>${number(total)}</span>
 <div class="bar" aria-hidden="true"><div style="width:${(100 * rate) / scale}%"></div><span style="left:${(100 * median) / scale}%"></span></div>
 <strong>${rateText(rate)}</strong><span>${rateText(median)}</span></div>`;
}
function evidenceLabel(posts) {
  const authors = new Set(posts.map(([, handle]) => handle.toLowerCase())).size;
  return `${posts.length} verified quote${posts.length === 1 ? "" : "s"} by ${authors} creator${authors === 1 ? "" : "s"}`;
}
function reportTotal(launch) {
  return Number.isSafeInteger(launch.quoteCount) && launch.quoteCount > 0
    ? number(launch.quoteCount) + " reported quotes overall" : "Total quotes unknown";
}

function quoteEvidence({ launch, verifiedEarly: posts }) {
  if (!posts?.length) return "";
  const links = posts.map(([id, handle]) => {
    const time = new Date(postMillis(id)).toISOString();
    return `<a href="https://x.com/${handle}/status/${id}" ${external}>
      <time datetime="${time}" title="${time}">+${runtime(elapsedSeconds(id, launch.id))}</time>
      @${handle} ↗</a>`;
  });
  return `<details class="quoteEvidence"><summary>${evidenceLabel(posts)} in the first 25m</summary>
    <p class="context">The map shows up to 25 creators, using each person’s earliest sampled quote. These links include repeat posts. X search can miss quotes.</p>
    <div>${links.join("")}</div></details>`;
}

function breakdown(item) {
  const checks = Object.values(item.checks || {});
  const disclosures = disclosureCount(item);
  const matched = checks.filter((c) => c.parentCheck === "matched").length;
  const provider = checks.filter((c) => c.parentCheck === "provider").length;
  const searched = checks.filter((c) => c.parentCheck === "search").length;
  const windowQuotes = launchQuotes(item);
  const earlyChecked = windowQuotes.filter((q) =>
    ["matched", "search", "direct"].includes(item.checks?.[q.id]?.parentCheck)).length;
  const lookups = checks.filter(c => c.checkedVia === "getxapi").length;
  const source = [provider || matched && item.via ? `<a href="https://getanyapi.com/api/twitter/quotes" ${external}>AnyAPI ↗</a>` : "",
    lookups ? "GetXAPI" : "", matched + searched > lookups ? "FxTwitter" : "", "X"].filter(Boolean).join(" · ");
  const provenance = [
    lookups && `${lookups} checked via GetXAPI`,
    matched + searched > lookups && `${matched + searched - lookups} checked via FxTwitter`,
    provider && `${provider} from AnyAPI only`,
  ].filter(Boolean).join(" · ");
  const early = windowQuotes.length;
  const { launch: l, quotes, slug, via, imageSource } = item;
  const rows = stats(item);
  const mix = repostMix(item);
  const fullLabel = [quotes.length && quoteLabel(quotes.length),
    mix.count && `${mix.count} repost${mix.count === 1 ? "" : "s"}`].filter(Boolean).join(" + ");
  const signal = rows.reduce((best, row) => (row.rank / row.count < best.rank / best.count ? row : best));
  const focus = rows.find((r) => r.label === "Quotes") || signal;
  const kind = focus.label.toLowerCase();
  const summary = `${number(focus.total)} ${kind} · ${rateText(focus.rate)} per 10,000 views vs. a median of ${rateText(focus.median)}.`;
  document.title = "LaunchReplay — " + l.title;
  const x = `https://x.com/${l.handle}/status/${l.id}`;
  const video = slug ? archive + "/" + slug : x;
  el(".library").classList.add("breakdown");
  el(".library").innerHTML = `<a href="#library" class="back">← All launches</a>
 <div class="feature">${launchMedia(item, video)}
 <div><div class="byline">${launchAvatar(item)}@${l.handle} · ${utcLabel(Date.parse(l.createdAt))} · ${number(l.views)} post views</div>
 <h1>${escapeHtml(l.title)}</h1><p>${item.take ? escapeHtml(item.take) : summary}</p>
 ${item.funding && item.poster ? `<p class="context">“${escapeHtml(l.body)}” — @${l.handle}</p>` : ""}
 ${item.review?.original === false ? '<p class="context">Archived launch · Original post unavailable at last check</p>' : ""}
 ${early ? `<p class="context">First 25 minutes · ${early} ${early === 1 ? "creator" : "creators"} · Earliest sampled quote +${runtime(windowQuotes[0].delay)}${earlyChecked < early ? " · " + earlyChecked + " verified" : ""}</p>`
   : '<p class="context missingEarly">First 25 minutes unavailable. We couldn’t verify an early quote.</p>'}
 ${quotes.length ? `<p class="context">${reportTotal(l)}${disclosures ? " · " + disclosures + (disclosures === 1 ? " affiliation" : " affiliations") : ""}</p>` : ""}
 ${provenance || item.added ? `<p class="context">Sources · ${[provenance, item.added && item.added + " verified in this tab"].filter(Boolean).join(" · ")}</p>` : ""}
 ${item.review?.search === "partial" ? '<p class="context">Partial X search · Earlier quotes may be missing.</p>' : ""}
 <div class="links">${early ? `<a class="boxed primary" href="#replay/${l.id}">▶ First 25m · ${quoteLabel(early)}</a>` : ""}
 ${early < quotes.length || mix.count ? `<a class="boxed" href="#sample/${l.id}">Archive · ${fullLabel}</a>` : ""}
 <button class="boxed ${early ? "" : "primary"}" id="discover">${early ? "Find more quotes" : "Find early quotes"}</button>
 <a href="${x}" ${external}>${item.funding ? "Funding announcement" : "Original post"} ↗</a></div>
 ${quoteEvidence(item)}
 </div></div>
 <div class="bench"><h2>Engagement per 10,000 views</h2>
 <p class="context">${rankText(item, focus)}</p>
 <div class="metricRow labels"><span>Action</span><span>Total</span><div class="barLabel">White line = median</div><span>Launch</span><span>Median</span></div>
 ${rows.map(benchmark).join("")}
 <footer>${via ? sources[via] : slug ? `<a href="${video}" ${external}>Kuchi ↗</a>` : "X"} · ${captureText(item)}. ${imageSource && imageSource !== via ? "X media via " + sources[imageSource] + ". " : ""}The median uses other launches with a recorded capture date. ${quotes.length ? `Sample via ${source}. Earlier quotes may be missing. Roles reflect public statements and do not establish payment.` : "Missing metrics are omitted. Use X search or Grok to look for direct quote links."}</footer></div>`;
  el("#discover").onclick = () => importPanel(x, item);
  setupPlayer(item, video);
}
function frame() {
  host.innerHTML = `<header class="top"><a href="#library">${blank.querySelector(".brand").outerHTML}</a><div class="actions">${actions}</div></header>
 <div class="library" role="main"></div>`;
  const dialog = blank.querySelector("dialog").cloneNode(true);
  host.append(dialog);
  installDialog(dialog, el("#close"));
  const events = new AbortController();
  active = {
    signal: events.signal,
    show(html) {
      el("#detail").innerHTML = html;
      dialog.showModal();
      dialog.scrollTop = 0;
    },
    dispose() {
      events.abort();
      if (dialog.open) dialog.close();
    },
  };
}
function quoteLabel(n) {
  return n + (n === 1 ? " quote" : " quotes");
}

function route() {
  active?.dispose();
  if (location.hash === "#december") {
    period = "December";
    filter = "All";
    page = 0;
  }
  const collection = collections.get(location.hash);
  if (collection && collection !== filter) {
    if (location.hash === "#gaps") period = "All dates";
    filter = collection;
    page = 0;
  }
  const [, mode, id] = /^#(launch|replay|sample|quotes)\/(\d+)$/.exec(location.hash) || [];
  const item = expanded.get(id) || gallery.find((s) => s.launch.id === id);
  const autoplay = playOnArrival === location.hash || (!active && (mode === "replay" || mode === "sample"));
  playOnArrival = "";
  const report = location.hash === "#local" ? localReport : libraryReport(item, mode);
  if (report) {
    host.replaceChildren(...blank.cloneNode(true).childNodes);
    el("#info span").textContent = "";
    el(".brand").outerHTML =
      `<a class="back" href="${item ? "#launch/" + id : "#library"}">← ${item ? "Breakdown" : "Library"}</a>`;
    el(".actions").insertAdjacentHTML("afterbegin", actions);
    active = mountReport(structuredClone(report), (paragraph) => {
      if (!item && !report.poster) return;
      const url = report.slug ? archive + "/" + report.slug
        : "https://x.com/" + report.launch.handle + "/status/" + report.launch.id;
      paragraph.insertAdjacentHTML("afterend", launchMedia(report, url));
      setupPlayer(report, url);
    });
    if (!item && report.checked && report.rejected.length)
      el(".meta").insertAdjacentHTML(
        "beforeend",
        `<span>${report.rejected.length} skipped</span>`,
      );
    if (item?.added)
      el(".meta").insertAdjacentHTML("beforeend", `<span>${item.added} added in this tab</span>`);
    if (item) {
      const bounded = mode === "replay";
      const early = bounded ? report.quotes : launchQuotes(item);
      const timing = el(".sampleTiming") || el(".meta");
      if (!bounded && timing !== el(".meta")) {
        timing.replaceChildren(early.length
          ? "Archive · " + early.length + " creators in the first 25m"
          : "Archive · First 25 minutes unavailable");
      } else if (!bounded) {
        timing.insertAdjacentHTML("beforeend", "<span>Archive · Repost times unknown</span>");
      } else timing.prepend("First 25m · ");
      if (bounded && item.verifiedEarly?.length && (item.review || item.verifiedEarly.length > early.length)) {
        el(".sampleCount").textContent = reportTotal(item.launch);
        const evidence = document.createElement("a");
        evidence.href = "#quotes/" + id;
        evidence.textContent = evidenceLabel(item.verifiedEarly);
        const limit = item.verifiedEarly.length > early.length ? " · Replay covers " + early.length + " creators" : "";
        timing.replaceChildren("First 25m · ", evidence,
          " · Earliest found +" + runtime(early[0].delay) + limit);
      }
      if (early.length) timing.append(" · Earlier quotes may be missing");
      if (bounded ? early.length < item.quotes.length || repostMix(item).count : early.length) {
        const toggle = document.createElement("a");
        toggle.href = (bounded ? "#sample/" : "#replay/") + id;
        toggle.textContent = bounded ? "Archive" : "Replay first 25m";
        timing.append(" · ", toggle);
      }
    }
    if (item && report.quotes[0]?.delay > 0 && el(".sampleTiming")) {
      const find = document.createElement("button");
      find.textContent = "Find earlier quotes";
      find.onclick = () => importPanel(`https://x.com/${item.launch.handle}/status/${id}`, item);
      el(".sampleTiming").append(find);
    }
    const pending = drafts.get(item?.launch.id || "new");
    if (pending?.remaining && pending.original === report.launch.id && (item || report.checked)) {
      const resume = document.createElement("button");
      resume.className = "resumeBatch";
      resume.textContent = "Check " + pending.remaining + " more →";
      resume.onclick = () => importPanel(pending.url, item || null);
      el(".meta").append(resume);
    }
    if (autoplay && !report.snapshotOnly && !matchMedia("(prefers-reduced-motion: reduce)").matches) el("#play").click();
  } else {
    frame();
    if (item) breakdown(item);
    else library();
  }
  el("#analyze").onclick = () => importPanel();
  const returning = !report && !item && lastCard;
  const focus = (returning && el('a[href="' + lastCard + '"]')) || el("h1");
  if (focus.tagName === "H1") focus.tabIndex = -1;
  focus.focus({ preventScroll: true });
  window.scrollTo(0, returning ? returnY : 0);
  if (mode === "quotes" && el(".quoteEvidence")) {
    el(".quoteEvidence").open = true;
    el(".quoteEvidence summary").focus();
    el(".quoteEvidence").scrollIntoView({ block: "nearest" });
  }
}
host.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (img.tagName !== "IMG") return;
    if (img.classList.contains("launchAvatar")) return img.remove();
    if (img.parentElement?.classList.contains("frame") && img.nextElementSibling?.content)
      img.replaceWith(img.nextElementSibling.content);
  },
  true,
);
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
host.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#replay/"], a[href^="#sample/"]');
  if (link && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
    playOnArrival = link.hash;
});
window.addEventListener("hashchange", route);
host.addEventListener("pointerdown", () => document.body.classList.add("pointer"));
host.addEventListener("pointermove", () => document.body.classList.add("pointer"));
host.addEventListener("keydown", () => document.body.classList.remove("pointer"));
route();

function importPanel(startUrl = "", base = null) {
  const draftKey = base?.launch.id || "new";
  const draft = drafts.get(draftKey);
  let continuation = draft?.continuation;
  let remainingCount = draft?.remaining;
  const adding = !!base?.quotes.length;
  active.show(`<div class="analysis">
 <h2 id="detailTitle">Analyze a launch</h2>
 <div id="sourceEditor">
 <label for="postUrl">Launch post on X</label>
 <input type="url" id="postUrl" placeholder="https://x.com/handle/status/…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="urlStatus">
 <div role="status" id="urlStatus"></div>
 <button class="boxed primary" id="continue">Continue →</button>
 </div>
 <div id="promptBox" hidden>
 <div class="sourceRow">
 <a id="sourceLink" ${external}></a>
 <button id="editSource">Change</button>
 </div>
 <a id="sampleReplay" hidden></a>
 <div id="discovery">
 <div class="searchWindows"><span>Search X</span>
 <a id="beforeSearch" hidden ${external}>Earlier quotes ↗</a>
 <a id="shortSearch" ${external}>First 2m ↗</a>
 <a id="earlySearch" ${external}>First 25m ↗</a>
 <a id="daySearch" ${external}>First day ↗</a></div>
 <p>${adding ? "Keep the " + base.quotes.length + " existing posts and add new quotes in this tab." : "Paste direct quote links from X or use the Grok prompt to find up to 25 early creators."}</p>
 <button id="preview" aria-expanded="false" aria-controls="prompt">Preview prompt</button>
 <pre id="prompt" hidden></pre>
 <p id="copyStatus" role="status" hidden>Copy the selected prompt manually, then <a href="https://grok.com/" id="manualGrok" ${external}>open Grok ↗</a>.</p>
 <button id="copyPrompt" class="boxed primary">Copy prompt &amp; open Grok ↗</button>
 <button id="skipGrok">Paste quote links</button>
 </div>
 <div id="verification" hidden>
 <div class="sectionLabel"><label for="quoteLinks">Quote links</label><span id="linkCount" role="status">Up to 25 links</span></div>
 <textarea id="quoteLinks" rows="4" placeholder="Paste Grok’s answer or links from X" spellcheck="false" maxlength="40000" aria-describedby="linkCount checkStatus"></textarea>
 <div id="batchHint" role="status" hidden></div>
 <button id="checkQuotes" class="boxed primary" disabled>Verify and replay →</button>
 <div role="status" id="checkStatus"></div>
 <p>Only public post IDs go to <a href="https://github.com/FxEmbed/FxEmbed/wiki/Status-Fetch-API" ${external}>FxTwitter</a> for verification.</p>
 <div class="returnLinks"><button id="backPrompt">← Back to prompt</button><a id="openGrok" href="https://grok.com/" ${external}>Open Grok ↗</a></div>
 </div>
 </div>
 <details class="live"><summary>Import JSON or use the X API</summary>
 <p>Your LaunchReplay JSON file stays in this tab.</p>
 <input id="snapshot" type="file" accept=".json,application/json" hidden>
 <button class="boxed" id="openFile">Choose JSON file</button>
 <a class="spec" href="${repo}/blob/main/docs/input.md" ${external}>File format ↗</a>
 <div role="alert" id="fileError"></div>
 <p>The X API requires a launch link and Node.js 22+. X may charge for reads.</p>
 <div id="commandBox" hidden><pre id="command"></pre><button id="copyCmd" class="boxed">Copy command</button>
 <p>Set X_BEARER_TOKEN in your terminal, run the command, then open the HTML report or import its JSON above.</p></div>
 <a class="spec" href="${repo}/blob/main/docs/cli.md#fetch-from-x" ${external}>Read the setup guide ↗</a></details></div>`);
  const el = (selector) => host.querySelector(selector);
  const input = el("#snapshot");
  el("#openFile").onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const alert = el("#fileError");
    try {
      if (file.size > 10000000) throw new Error("Choose a JSON file smaller than 10 MB.");
      const raw = JSON.parse(await file.text());
      const report = { ...normalize(raw), demo: raw.demo === true };
      if (!input.isConnected || !el("dialog").open) return;
      localReport = report;
      if (location.hash === "#local") route();
      else location.hash = "local";
    } catch (error) {
      alert.textContent =
        error instanceof SyntaxError
          ? "That file is not valid JSON. Check the file format and try again."
          : error.message;
      input.value = "";
    }
  };
  const link = el("#postUrl"),
    edit = el("#editSource"),
    copy = el("#copyPrompt"),
    prompt = el("#prompt"),
    preview = el("#preview"),
    copyStatus = el("#copyStatus"),
    back = el("#backPrompt");
  const dialog = el("dialog"),
    status = el("#checkStatus"),
    check = el("#checkQuotes"),
    answers = el("#quoteLinks");
  function rememberDraft() {
    drafts.set(draftKey, {
      url: link.value, original: selected?.id, answer: answers.value, continuation,
      remaining: remainingCount,
      editing: !el("#sourceEditor").hidden, verifying: !el("#verification").hidden,
    });
  }
  let controller;
  dialog.addEventListener("close", () => controller?.abort(), { once: true });
  check.onclick = async () => {
    const launch = postLink(link.value);
    if (!launch) {
      link.focus();
      status.textContent = "Enter the launch URL first.";
      return;
    }
    if (check.disabled) return;
    try {
      const { ids, rest } = quoteBatch(answers.value, launch.id, (base || continuation)?.quotes);
      controller = new AbortController();
      check.textContent = "Checking launch…";
      check.disabled = link.disabled = answers.disabled = edit.disabled = back.disabled = true;
      status.textContent = "";
      const result = await verifyLinks(
        launch.id,
        ids,
        (id) => readPost(id, controller),
        (n, total) => {
          check.textContent = "Checking link " + n + " of " + total + "…";
        },
      );
      if (!dialog.isConnected || !dialog.open || controller.signal.aborted) return;
      if (adding) expanded.set(launch.id, extendReplay(base, result));
      else if (continuation) {
        localReport = extendReplay(continuation, result);
        localReport.rejected = [...continuation.rejected, ...result.rejected];
      } else localReport = result;
      if (rest.length) {
        answers.value = rest.join("\n");
        if (!adding) continuation = localReport;
        remainingCount = rest.length;
        rememberDraft();
      } else drafts.delete(draftKey);
      const destination = adding ? (launchQuotes(expanded.get(launch.id)).length ? "#replay/" : "#sample/") + launch.id : "#local";
      playOnArrival = destination;
      if (location.hash === destination) route();
      else location.hash = destination;
    } catch (error) {
      status.textContent = error.name === "AbortError" ? "Check timed out. Try again." : error.message;
    } finally {
      check.disabled = link.disabled = answers.disabled = edit.disabled = back.disabled = false;
      check.textContent = check.dataset.ready;
    }
  };
  function showPrompt(visible) {
    prompt.hidden = !visible;
    preview.setAttribute("aria-expanded", String(visible));
    preview.textContent = visible ? "Hide prompt" : "Preview prompt";
    if (!visible) copyStatus.hidden = true;
  }
  preview.onclick = () => showPrompt(prompt.hidden);
  function showVerification(visible) {
    el("#discovery").hidden = visible;
    el("#verification").hidden = !visible;
    el("#skipGrok").textContent = answers.value.trim() ? "Return to quote links" : "Paste quote links";
    rememberDraft();
    dialog.scrollTop = 0;
    (visible ? answers : copy).focus();
  }
  back.onclick = () => showVerification(false);
  el("#skipGrok").onclick = el("#manualGrok").onclick = () => showVerification(true);
  copy.onclick = async () => {
    const text = prompt.textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (!copy.isConnected || !dialog.open || text !== prompt.textContent) return;
      showPrompt(true);
      copyStatus.hidden = false;
      window.getSelection().selectAllChildren(prompt);
      return;
    }
    if (!copy.isConnected || !dialog.open || text !== prompt.textContent) return;
    showPrompt(false);
    showVerification(true);
    el("#openGrok").click();
  };
  let selected;
  function updateLinks() {
    const count = el("#linkCount");
    answers.removeAttribute("aria-invalid");
    const hint = el("#batchHint");
    hint.hidden = true;
    check.textContent = adding || continuation ? "Verify and add →" : "Verify and replay →";
    status.textContent = "";
    check.disabled = true;
    count.textContent = "Up to 25 links";
    if (answers.value.trim()) {
      try {
        const { ids, remaining, known } = quoteBatch(answers.value, selected.id, (base || continuation)?.quotes);
        const n = ids.length + remaining;
        count.textContent = n + (adding ? " new" : "") + (n === 1 ? " link" : " links");
        if (remaining) check.textContent = "Verify first 25 →";
        hint.textContent = [
          known && known + " already in the replay.",
          remaining && (remaining === 1 ? "1 link stays" : remaining + " links stay") + " in your draft for the next check.",
        ].filter(Boolean).join(" ");
        hint.hidden = !hint.textContent;
        check.dataset.ready = check.textContent;
        check.disabled = false;
      } catch (error) {
        answers.setAttribute("aria-invalid", "true");
        status.textContent = error.message;
      }
    }
  }
  answers.oninput = () => {
    remainingCount = 0;
    updateLinks();
    rememberDraft();
  };
  function choosePost() {
    const post = postLink(link.value);
    if (!post) {
      link.setAttribute("aria-invalid", "true");
      el("#urlStatus").textContent = "Paste the full link to a public X post.";
      link.focus();
      return;
    }
    if (selected?.id !== post.id) {
      continuation = undefined;
      remainingCount = 0;
      answers.value = "";
      el("#skipGrok").textContent = "Paste quote links";
      el("#verification").hidden = true;
      el("#discovery").hidden = false;
      showPrompt(false);
    }
    selected = post;
    const item = expanded.get(post.id) || gallery.find((s) => s.launch.id === post.id);
    el("#sourceLink").href = post.url;
    el("#detailTitle").textContent = item?.launch.title || "@" + post.handle;
    el("#sourceLink").textContent = item
      ? "@" + item.launch.handle + " · " + dateLabel(item.launch.createdAt)
      : "Post " + post.id;
    const sample = el("#sampleReplay");
    sample.href = "#sample/" + post.id;
    sample.hidden = adding || !!continuation || !item?.quotes.length || location.hash === sample.hash;
    if (!sample.hidden) sample.textContent = "View archive · " + quoteLabel(item.quotes.length);
    updateLinks();
    el("#sourceEditor").hidden = true;
    el(".live").hidden = true;
    el("#promptBox").hidden = false;
    rememberDraft();
    dialog.scrollTop = 0;
    (el("#verification").hidden ? (sample.hidden ? copy : sample) : answers).focus({ preventScroll: true });
  }
  edit.onclick = () => {
    el("#detailTitle").textContent = "Analyze a launch";
    el(".live").hidden = false;
    el("#sourceEditor").hidden = false;
    el("#promptBox").hidden = true;
    rememberDraft();
    link.focus();
    link.select();
  };
  el("#continue").onclick = choosePost;
  link.onkeydown = (event) => {
    if (event.key === "Enter") choosePost();
  };
  link.value = draft?.url || startUrl;
  function updateSource() {
    const post = postLink(link.value);
    link.removeAttribute("aria-invalid");
    el("#urlStatus").textContent = "";
    el("#commandBox").hidden = !post;
    el("#copyCmd").textContent = "Copy command";
    if (!post) return;
    const { start, end, url } = launchWindow(post.id);
    const earlier = base?.launch.id === post.id && earlierWindow(post.id, base.quotes);
    el("#beforeSearch").hidden = !earlier;
    if (earlier) {
      el("#beforeSearch").href = earlier.url;
      el("#beforeSearch").textContent = "Before +" + runtime(base.quotes[0].delay) + " ↗";
    }
    el("#shortSearch").href = launchWindow(post.id, 2).url;
    el("#earlySearch").href = url;
    el("#daySearch").href = launchWindow(post.id, 1440).url;
    el("#prompt").textContent =
      `Search public X posts for direct quotes of ${post.url} (post ID ${post.id}). Search from ${start} to ${end}, starting with the first two minutes. If results are capped, narrow the interval from launch before expanding it. Exclude replies, reposts, indirect quotes and the original author. Return up to 25 distinct creators, earliest direct quote URL per creator, one full https://x.com/handle/status/ID per line, oldest first. Return fewer links if needed. Never invent IDs or relationships.`;
    el("#prompt").textContent += " Results may be newest first. Follow all available pages or move the end of the search back to the earliest result and repeat until you reach launch time or find no older results. Only then select the 25 earliest distinct authors.";
    if (adding) el("#prompt").textContent += " Exclude already collected post IDs " + base.quotes.map((q) => q.id).join(", ") + ".";
    el("#command").textContent =
      "npx --package=https://codeload.github.com/ethan-ab/launchreplay/tar.gz/refs/heads/main launchreplay analyze " +
      post.url +
      " --out launch.html --json-out launch.json";
  }
  link.oninput = () => { updateSource(); rememberDraft(); };
  updateSource();
  el("#editSource").hidden = !!base;
  if (draft?.original) {
    selected = { id: draft.original };
    answers.value = draft.answer;
    el("#skipGrok").textContent = draft.answer.trim() ? "Return to quote links" : "Paste quote links";
    el("#verification").hidden = !draft.verifying;
    el("#discovery").hidden = draft.verifying;
  }
  if (startUrl || (draft && !draft.editing)) choosePost();
  else link.focus();
  el("#copyCmd").onclick = async (e) => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(el("#command").textContent);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select the command above to copy";
    }
  };
}
