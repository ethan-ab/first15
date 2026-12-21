const gallery = JSON.parse(document.getElementById("catalog").textContent);
const host = document.getElementById("playground");
const blank = host.cloneNode(true);
const repo = "https://github.com/ethan-ab/first15";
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
const actions = `<a class="github" href="${repo}" ${external}>GitHub ↗</a>
<button id="analyze" class="boxed">+ Analyze<span> your own</span></button>`;
let active,
  localReport,
  query = "",
  order = "featured",
  filter = location.hash === "#replays" ? "Quote replay" : "All",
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
let period = "Last 3 months",
  page = 0;
const pageSize = 36;
const filters = {
  All: () => true,
  "Under 30s": (s) => s.seconds > 0 && s.seconds < 30,
  "30–60s": (s) => s.seconds >= 30 && s.seconds <= 60,
  "Over 60s": (s) => s.seconds > 60,
  "Quote counts": (s) => s.launch.quoteCount != null,
  "Quote replay": (s) => s.quotes.length > 0,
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
function thumbnail(item) {
  const inner = item.poster
    ? `<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${item.poster}">`
    : `<div class="statThumb"><strong>${compact.format(item.launch.views)}</strong>post views on X</div>`;
  return `<div class="frame">${inner}${item.seconds ? `<span class="runtime">${runtime(item.seconds)}</span>` : ""}</div>`;
}
function card(item) {
  const { launch: l, quotes } = item;
  return `<a href="#launch/${l.id}" class="launchCard">
 ${thumbnail(item)}<div class="byline">@${l.handle} · ${dateLabel(l.createdAt)} ${quotes.length ? '<span class="replayFlag">▶ Quote replay</span>' : ""}</div>
 <h2>${escapeHtml(l.title)}</h2>
 <div class="numbers">${compact.format(l.views)} views <span>·</span> ${l.quoteCount != null ? number(l.quoteCount) + " quotes <span>·</span> " : ""}${compact.format(l.likes)} likes</div></a>`;
}
function updateLibrary(reset = true) {
  if (reset) page = 0;
  const term = query.trim().toLowerCase().replace(/^@/, "");
  const results = featured.filter(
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
  el("#cards").innerHTML = results
    .slice(page * pageSize, (page + 1) * pageSize)
    .map(card)
    .join("");
  el("#empty").hidden = !!results.length;
  el("#pager").hidden = pages < 2;
  el("#prev").disabled = !page;
  el("#next").disabled = page >= pages - 1;
  el("#pageNo").textContent = `Page ${page + 1} of ${pages}`;
  el("#rangeInfo").textContent =
    (period === "Last 3 months" ? "Sep 21 – Dec 21, 2026" : "Snapshot through Dec 21, 2026") +
    (["quotes", "rate"].includes(order) ? " · Only posts with reported quotes" : "");
  host
    .querySelectorAll(".filters button")
    .forEach((button) => button.setAttribute("aria-pressed", button.textContent === filter));
}
function library() {
  document.title = "First15 — Launch library";
  el(".library").innerHTML = `<div class="toolbar">
 <div><h1>Launch library <span id="total" aria-live="polite"></span></h1><div id="rangeInfo"></div></div>
 <div class="tools"><input type="search" aria-label="Search launches or handles" id="search" placeholder="Search launches">
 <select id="period" aria-label="Period">${Object.keys(periods)
   .map((p) => `<option>${p}</option>`)
   .join("")}</select>
 <select id="sort" aria-label="Sort launches">
 <option value="featured">Featured</option><option value="latest">Newest first</option>
 <option value="views">Most views</option><option value="quotes">Most quotes</option>
 <option value="rate">Top quote rate</option></select></div></div>
 <div class="filters" role="group" aria-label="Filter launches">${Object.keys(filters)
   .map((label) => `<button>${label}</button>`)
   .join("")}</div>
 <div id="cards"></div>
 <div id="pager"><button class="boxed" id="prev">← Previous</button><span id="pageNo"></span><button class="boxed" id="next">Next →</button></div>
 <div id="empty" hidden>No matches. <button class="boxed" id="clear">Reset filters</button></div>
 <footer>Launch data from ${sources.gridd}, ${sources.doomers}, ${sources.animatiq}, <a href="${archive}" ${external}>Kuchi ↗</a> and X. Metrics reflect individual snapshots. Only launches with checked posts have a quote replay.</footer>`;
  el("#period").value = period;
  el("#sort").value = order;
  el("#search").value = query;
  el("#search").oninput = (e) => {
    query = e.target.value;
    updateLibrary();
  };
  el("#period").onchange = (e) => {
    period = e.target.value;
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
  host.querySelectorAll(".filters button").forEach(
    (button) =>
      (button.onclick = () => {
        filter = button.textContent;
        if (filter === "Quote replay" || location.hash === "#replays") {
          history.replaceState(null, "", filter === "Quote replay" ? "#replays" : "#library");
        }
        updateLibrary();
      }),
  );
  el("#clear").onclick = () => {
    filter = "All";
    if (location.hash === "#replays") history.replaceState(null, "", "#library");
    query = el("#search").value = "";
    period = el("#period").value = "All dates";
    order = el("#sort").value = "featured";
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
const benchmarkGroups = [gallery.filter(recent), gallery];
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
      const index = sorted.findIndex((r) => r.item === item);
      const mid = (sorted.length - 2) / 2;
      const peer = (i) => sorted[i >= index ? i + 1 : i]?.rate;
      const median = (peer(Math.floor(mid)) + peer(Math.ceil(mid))) / 2;
      const rate = sorted[index].rate;
      const rank = 1 + sorted.filter((r) => r.rate > rate).length;
      return { label, total: value(item), count: sorted.length, rate, median, rank };
    });
}
const rateText = (n) => (n > 0 && n < 0.1 ? "&lt;0.1" : n.toFixed(1));
function benchmark({ label, total, rate, median }) {
  const scale = Math.max(rate, median, 1e-8);
  return `<div class="metricRow"><span>${label}</span><span>${number(total)}</span>
 <div class="bar" aria-hidden="true"><div style="width:${(100 * rate) / scale}%"></div><span style="left:${(100 * median) / scale}%"></span></div>
 <strong>${rateText(rate)}</strong><span>${rateText(median)}</span></div>`;
}
function breakdown(item) {
  const disclosures = Object.values(item.checks || {}).filter((c) => c.disclosure).length;
  const early = item.quotes.filter((q) => q.delay <= 1500).length;
  const { launch: l, quotes, slug, via, imageSource } = item;
  const rows = stats(item);
  const signal = rows.reduce((best, row) => (row.rank / row.count < best.rank / best.count ? row : best));
  const focus = rows.find((r) => r.label === "Quotes") || signal;
  const kind = signal.label.toLowerCase();
  const summary = `This launch drew ${number(signal.total)} ${kind} across ${number(l.views)} views. That works out to ${rateText(signal.rate)} ${kind} per 10,000 views, against a median of ${rateText(signal.median)} across the other measured launches.`;
  document.title = "First15 — " + l.title;
  const x = `https://x.com/${l.handle}/status/${l.id}`;
  const video = slug ? archive + "/" + slug : x;
  el(".library").classList.add("breakdown");
  el(".library").innerHTML = `<a href="#library" class="back">← All launches</a>
 <div class="feature"><a class="watch" href="${video}" ${external} aria-label="View launch on ${slug ? "Kuchi" : "X"}">${thumbnail(item)}${item.seconds ? "<span>▶</span>" : ""}</a>
 <div><div class="byline">@${l.handle} · ${dateLabel(l.createdAt)} · ${number(l.views)} post views</div>
 <h1>${escapeHtml(l.title)}</h1><p>${item.take ? escapeHtml(item.take) : summary}</p>
 ${quotes.length ? `<p class="context">${early} of ${quotes.length} sampled quotes in the first 25 minutes · ${disclosures} with a disclosed role or relationship</p>` : ""}
 <div class="links">${quotes.length ? `<a class="boxed primary" href="#replay/${l.id}">▶ Replay ${quotes.length} sampled quotes</a>` : ""}
 <button class="boxed ${quotes.length ? "" : "primary"}" id="discover">Find quotes with Grok</button>
 <a href="${x}" ${external}>Original post ↗</a></div>
 </div></div>
 <div class="bench"><h2>Engagement per 10,000 views</h2>
 <p class="context">This post ranks #${number(focus.rank)} of ${number(focus.count)} for ${focus.label.toLowerCase()} per view${recent(item) ? " in the three-month sample" : ""}.</p>
 <div class="metricRow labels"><span>Action</span><span>Total</span><div class="barLabel">White marker shows the median for each action</div><span>Launch</span><span>Median</span></div>
 ${rows.map(benchmark).join("")}
 <footer>${via ? sources[via] : slug ? `<a href="${video}" ${external}>Kuchi ↗</a>` : "X"} · ${via ? "Retrieved" : "Captured"} ${dateLabel(item.snapshot)}. ${imageSource && imageSource !== via ? "X preview via " + sources[imageSource] + ". " : ""}The median uses other launches with recorded counts for each action. Collection dates vary. ${quotes.length ? `Sample via <a href="https://getanyapi.com/api/twitter/quotes" ${external}>AnyAPI ↗</a> and X. Earlier quotes may be missing. Roles reflect public statements and do not establish payment.` : "Missing metrics are omitted. Use Grok to look for direct quote links."}</footer></div>`;
  el("#discover").onclick = () => importPanel(x);
}
function frame() {
  host.innerHTML = `<header class="top"><a href="#library">${blank.querySelector(".brand").outerHTML}</a><div class="actions">${actions}</div></header>
 <div class="library" role="main"></div>`;
  const dialog = blank.querySelector("dialog").cloneNode(true);
  host.append(dialog);
  el("#close").textContent = "×";
  el("#close").onclick = () => dialog.close();
  active = {
    show(html) {
      el("#detail").innerHTML = html;
      dialog.showModal();
    },
    dispose() {
      if (dialog.open) dialog.close();
    },
  };
}
function route() {
  active?.dispose();
  const [, mode, id] = /^#(launch|replay)\/(\d+)$/.exec(location.hash) || [];
  const item = gallery.find((s) => s.launch.id === id);
  const report =
    location.hash === "#local" ? localReport : mode === "replay" && item?.quotes.length ? item : null;
  if (report) {
    host.replaceChildren(...blank.cloneNode(true).childNodes);
    el("#info span").textContent = "";
    el(".brand").outerHTML =
      `<a class="back" href="${item ? "#launch/" + id : "#library"}">← ${item ? "Breakdown" : "Library"}</a>`;
    el(".actions").insertAdjacentHTML("afterbegin", actions);
    active = mountReport(structuredClone(item ? { ...report, checked: true } : report));
    if (!item && report.checked)
      el(".meta").insertAdjacentHTML(
        "beforeend",
        `<span>· ${report.quotes.length} direct quotes checked · ${report.rejected.length} skipped</span>`,
      );
    if (item)
      el(".meta").insertAdjacentHTML("beforeend", `<span>· ${report.quotes.length} sampled excerpts</span>`);
  } else {
    frame();
    if (item) breakdown(item);
    else library();
  }
  el("#analyze").onclick = () =>
    importPanel(item ? "https://x.com/" + item.launch.handle + "/status/" + item.launch.id : "");
  const returning = !report && !item && lastCard;
  const focus = (returning && el('a[href="' + lastCard + '"]')) || el("h1");
  if (focus.tagName === "H1") focus.tabIndex = -1;
  focus.focus({ preventScroll: true });
  window.scrollTo(0, returning ? returnY : 0);
}
host.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (img.tagName !== "IMG") return;
    if (img.parentElement.classList.contains("frame")) img.replaceWith("Preview unavailable");
    else img.style.visibility = "hidden";
  },
  true,
);
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.addEventListener("hashchange", route);
host.addEventListener("pointermove", () => document.body.classList.add("pointer"));
host.addEventListener("keydown", () => document.body.classList.remove("pointer"));
route();

function importPanel(startUrl = "") {
  active.show(`<h2 id="detailTitle">Analyze a launch</h2>
 <p>Find up to 25 creators who quoted a launch. Use Grok’s free search allowance or paste links you already have.</p>
 <div class="grok">
 <label for="postUrl">1. Original post on X</label>
 <input type="url" id="postUrl" placeholder="https://x.com/handle/status/…" autocomplete="off">
 <div role="status" id="urlStatus"></div>
 <div id="promptBox" hidden>
 <div class="links"><button id="copyPrompt" class="boxed">Copy prompt</button><a href="https://grok.com/" ${external}>Open Grok ↗</a></div>
 <details><summary>Preview prompt</summary><pre id="prompt"></pre></details>
 </div>
 <label for="quoteLinks">2. Paste Grok’s answer or direct quote links</label>
 <textarea id="quoteLinks" rows="4" placeholder="One X post link per line" maxlength="40000"></textarea>
 <label for="company">Company @handle for affiliation checks</label>
 <input id="company" type="text" maxlength="16" placeholder="Defaults to the launch author" autocomplete="off">
 <button id="checkQuotes" class="boxed primary">Verify and replay</button>
 <div role="status" id="checkStatus"></div>
 <p>Verification sends public post IDs to <a href="https://github.com/FxEmbed/FxEmbed/wiki/Status-Fetch-API" ${external}>FxTwitter ↗</a>. Only confirmed direct quotes appear. The earliest results are a sample. No API key required.</p>
 </div>
 <details class="live"><summary>Open a local file or use the X API</summary>
 <p>Your First15 JSON file stays in this tab.</p>
 <input id="snapshot" type="file" accept=".json,application/json" hidden>
 <button class="boxed" id="openFile">Choose JSON file</button>
 <a class="spec" href="${repo}/blob/main/docs/input.md" ${external}>File format ↗</a>
 <div role="alert" id="fileError"></div>
 <p>Enter a launch link above to generate a terminal command. Requires Node.js 22+ and X API access. X may charge for reads.</p>
 <div id="commandBox" hidden><pre id="command"></pre><button id="copyCmd" class="boxed">Copy command</button>
 <p>Set X_BEARER_TOKEN in your terminal, run the command, then open the HTML report or import its JSON above.</p></div>
 <a class="spec" href="${repo}#fetch-from-x" ${external}>Read the setup guide ↗</a></details>`);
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
  const link = el("#postUrl");
  const dialog = el("dialog"),
    status = el("#checkStatus"),
    check = el("#checkQuotes"),
    answers = el("#quoteLinks");
  let controller;
  dialog.addEventListener("close", () => controller?.abort(), { once: true });
  async function read(id) {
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
  check.onclick = async () => {
    const launch = postLink(link.value);
    if (!launch) {
      link.focus();
      status.textContent = "Enter the launch URL first.";
      return;
    }
    if (check.disabled) return;
    try {
      const ids = quoteIds(answers.value, launch.id);
      controller = new AbortController();
      status.textContent = "Checking original post…";
      check.disabled = link.disabled = answers.disabled = el("#company").disabled = true;
      const result = await verifyLinks(
        launch.id,
        ids,
        read,
        (n, total) => {
          status.textContent = "Checking link " + n + " of " + total + "…";
        },
        el("#company").value.trim().replace(/^@/, ""),
      );
      if (!dialog.isConnected || !dialog.open || controller.signal.aborted) return;
      localReport = result;
      if (location.hash === "#local") route();
      else location.hash = "local";
    } catch (error) {
      status.textContent = error.name === "AbortError" ? "Check timed out. Try again." : error.message;
    } finally {
      check.disabled = link.disabled = answers.disabled = false;
      if (check.isConnected) el("#company").disabled = false;
    }
  };
  el("#copyPrompt").onclick = async (e) => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(el("#prompt").textContent);
      button.textContent = "Copied";
    } catch {
      el("#promptBox details").open = true;
      button.textContent = "Select the prompt below";
    }
  };
  link.value = startUrl;
  link.oninput = () => {
    const post = postLink(link.value);
    el("#company").placeholder = post
      ? "@" + post.handle + " (launch author)"
      : "Defaults to the launch author";
    el("#urlStatus").textContent = link.value && !post ? "Enter the full link to an X post." : "";
    el("#promptBox").hidden = el("#commandBox").hidden = !post;
    el("#copyPrompt").textContent = "Copy prompt";
    el("#copyCmd").textContent = "Copy command";
    if (!post) return;
    el("#prompt").textContent =
      `Search public X posts for direct quotes of ${post.url} (post ID ${post.id}). Find the earliest 25 distinct creators you can verify, prioritizing the first 25 minutes. Exclude replies, reposts, indirect quotes, and the original author. Return only the earliest direct quote URL per creator, one full https://x.com/handle/status/ID per line, oldest first. Return fewer links if needed. Never invent IDs or relationships.`;
    el("#command").textContent =
      "npx --package=https://codeload.github.com/ethan-ab/first15/tar.gz/refs/tags/v0.2.0 first15 analyze " +
      post.url +
      " --out launch.html --json-out launch.json";
  };
  link.oninput();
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
