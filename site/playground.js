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
  filter = "All",
  returnY = 0,
  lastCard;
const filters = {
  All: () => true,
  "Under 30s": (s) => s.seconds < 30,
  "30–60s": (s) => s.seconds >= 30 && s.seconds <= 60,
  "Over 60s": (s) => s.seconds > 60,
  "Quote replay": (s) => s.quotes.length > 0,
};
// Pick one launch per account for the opening rows.
const picks = [
  "treg_ai",
  "claudeai",
  "cursor_ai",
  "NotionHQ",
  "krea_ai",
  "interaction",
  "linear",
  "ElevenLabs",
  "readwise",
  "vercel",
  "bot",
  "CashApp",
]
  .map((handle) => gallery.find((s) => s.launch.handle === handle))
  .filter(Boolean);
const featured = [...picks, ...gallery.filter((s) => !picks.includes(s))];
const sorters = {
  latest: (a, b) => b.launch.createdAt.localeCompare(a.launch.createdAt),
  views: (a, b) => b.launch.views - a.launch.views,
  quotes: (a, b) => b.launch.quoteCount - a.launch.quoteCount,
  rate: (a, b) => b.launch.quoteCount / b.launch.views - a.launch.quoteCount / a.launch.views,
};
function thumbnail(item) {
  return `<div class="frame"><img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${item.poster}">
    <span class="time">${runtime(item.seconds)}</span></div>`;
}
function card(item) {
  const { launch: l, quotes } = item;
  return `<a href="#launch/${l.id}" class="launchCard">
    ${thumbnail(item)}
    <div class="byline">@${l.handle} · ${dateLabel(l.createdAt)} ${quotes.length ? '<span class="replayFlag">▶ Quote replay</span>' : ""}</div>
    <h2>${escapeHtml(l.title)}</h2>
    <div class="numbers">${compact.format(l.views)} views <span>·</span> ${number(l.quoteCount)} quotes <span>·</span> ${compact.format(l.likes)} likes</div>
  </a>`;
}
function updateLibrary() {
  const term = query.trim().toLowerCase().replace(/^@/, "");
  const results = featured.filter(
    (s) =>
      filters[filter](s) &&
      [s.launch.title, s.launch.handle, s.launch.name, s.take].some((v) => v.toLowerCase().includes(term)),
  );
  if (order !== "featured") results.sort(sorters[order]);
  el("#total").textContent = results.length;
  el("#cards").innerHTML = results.map(card).join("");
  el("#empty").hidden = !!results.length;
  host
    .querySelectorAll(".filters button")
    .forEach((button) => button.setAttribute("aria-pressed", button.textContent === filter));
}
function library() {
  document.title = "First15 — Launch library";
  el(".library").innerHTML = `<div class="toolbar">
    <h1>Launch library <span id="total" aria-live="polite"></span></h1>
    <div class="tools"><input type="search" aria-label="Search launches or handles" id="search" placeholder="Search launches">
    <select id="sort" aria-label="Sort launches">
    <option value="featured">Featured</option><option value="latest">Newest first</option>
    <option value="views">Most views</option><option value="quotes">Most quotes</option>
    <option value="rate">Top quote rate</option></select></div></div>
    <div class="filters" role="group" aria-label="Filter launches">${Object.keys(filters)
      .map((label) => `<button>${label}</button>`)
      .join("")}</div>
    <div id="cards"></div>
    <div id="empty" hidden>No matches. <button class="boxed" id="clear">Reset filters</button></div>
    <footer>Video previews and post metrics from <a href="${archive}" ${external}>Kuchi ↗</a> and X. Counts reflect individual snapshots.</footer>`;
  el("#sort").value = order;
  el("#search").value = query;
  el("#search").oninput = (e) => {
    query = e.target.value;
    updateLibrary();
  };
  el("#sort").onchange = (e) => {
    order = e.target.value;
    updateLibrary();
  };
  host.querySelectorAll(".filters button").forEach(
    (button) =>
      (button.onclick = () => {
        filter = button.textContent;
        updateLibrary();
      }),
  );
  el("#clear").onclick = () => {
    filter = "All";
    query = el("#search").value = "";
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
  updateLibrary();
}
const metrics = [
  ["Quotes", (s) => s.launch.quoteCount],
  ["Reposts", (s) => s.reposts],
  ["Replies", (s) => s.replies],
  ["Likes", (s) => s.launch.likes],
  ["Bookmarks", (s) => s.bookmarks],
];
function benchmark(item, [label, value]) {
  if (value(item) == null) return "";
  const rate = (s) => (10000 * value(s)) / s.launch.views;
  const peers = gallery
    .filter((s) => s !== item && value(s) != null)
    .map(rate)
    .sort((a, b) => a - b);
  const mid = Math.floor(peers.length / 2);
  const median = (peers[mid] + peers[peers.length - 1 - mid]) / 2;
  const current = rate(item);
  const scale = Math.max(current, median, 1e-8);
  const display = (n) => (n > 0 && n < 0.1 ? "<0.1" : n.toFixed(1));
  return `<div class="metricRow"><span>${label}</span><span>${number(value(item))}</span>
    <div class="bar" aria-hidden="true"><div style="width:${(100 * current) / scale}%"></div><span style="left:${(100 * median) / scale}%"></span></div>
    <strong>${display(current)}</strong><span>${display(median)}</span></div>`;
}
function breakdown(item) {
  const { launch: l, quotes, slug } = item;
  const rank = 1 + gallery.filter((s) => sorters.rate(s, item) < 0).length;
  document.title = "First15 — " + l.title;
  const x = `https://x.com/${l.handle}/status/${l.id}`;
  const video = slug ? archive + "/" + slug : x;
  el(".library").classList.add("breakdown");
  el(".library").innerHTML = `<a href="#library" class="back">← All launches</a>
    <div class="feature"><a class="watch" href="${video}" ${external} aria-label="Watch launch video on ${slug ? "Kuchi" : "X"}">${thumbnail(item)}<span>▶</span></a>
    <div><div class="byline">@${l.handle} · ${dateLabel(l.createdAt)} · ${number(l.views)} post views</div>
    <h1>${escapeHtml(l.title)}</h1><p>${escapeHtml(item.take)}</p>
    <div class="links">${quotes.length ? `<a class="boxed primary" href="#replay/${l.id}">▶ Replay ${quotes.length} sampled quotes</a>` : `<a class="boxed" href="${video}" ${external}>Watch on Kuchi ↗</a>`}
    <a href="${x}" ${external}>Original post ↗</a></div>
    </div></div>
    <div class="bench"><h2>Engagement per 10,000 views</h2>
    <p class="context">This post ranks #${rank} of ${gallery.length} for quotes per view.</p>
    <div class="metricRow labels"><span>Action</span><span>Total</span><div class="barLabel">White marker shows the median for each action</div><span>Launch</span><span>Median</span></div>
    ${metrics.map((metric) => benchmark(item, metric)).join("")}
    <footer>${slug ? `<a href="${video}" ${external}>Kuchi ↗</a>` : "X"} snapshot from ${dateLabel(item.snapshot)}. The median uses other launches with recorded counts for each action. Collection dates vary. ${quotes.length ? `The replay shows excerpts from ${quotes.length} of ${l.quoteCount} reported quotes.` : "Individual quote posts were unavailable for this snapshot."}</footer></div>`;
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
    active = mountReport(structuredClone(report));
    if (item)
      el(".meta").insertAdjacentHTML("beforeend", `<span>· ${report.quotes.length} sampled excerpts</span>`);
  } else {
    frame();
    if (item) breakdown(item);
    else library();
  }
  el("#analyze").onclick = importPanel;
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

function importPanel() {
  active.show(`<h2 id="detailTitle">Analyze your launch</h2>
    <p>Open a First15 JSON snapshot. Your file stays in this tab.</p>
    <input id="snapshot" type="file" accept=".json,application/json" hidden>
    <button class="boxed" id="openFile">Choose JSON file</button>
    <a class="spec" href="${repo}/blob/main/docs/input.md" target="_blank" rel="noopener">File format ↗</a>
    <div role="alert" id="fileError"></div>
    <section class="live"><h3>Start with an X link</h3>
    <p>Paste a launch URL to generate a command for your terminal. Live collection requires Node.js 22+ and X API access. X may charge for reads.</p>
    <label for="postUrl">X post URL</label>
    <input type="url" id="postUrl" placeholder="https://x.com/handle/status/…" autocomplete="off">
    <div role="status" id="urlStatus"></div>
    <div id="commandBox" hidden><pre id="command"></pre><button id="copyCmd" class="boxed">Copy command</button>
    <p>Set X_BEARER_TOKEN in your terminal, run the command, then open the HTML report or import its JSON above.</p></div>
    <a class="spec" href="${repo}#fetch-from-x" target="_blank" rel="noopener">Read the setup guide ↗</a></section>`);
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
  link.oninput = () => {
    const match =
      /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d{1,19})\/?(?:[?#].*)?$/i.exec(
        link.value.trim(),
      );
    el("#urlStatus").textContent = link.value && !match ? "Enter the full link to an X post." : "";
    el("#commandBox").hidden = !match;
    el("#copyCmd").textContent = "Copy command";
    if (match)
      el("#command").textContent =
        "npx --package=https://codeload.github.com/ethan-ab/first15/tar.gz/refs/tags/v0.2.0 first15 analyze https://x.com/" +
        match[1] +
        "/status/" +
        match[2] +
        " --out launch.html --json-out launch.json";
  };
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
