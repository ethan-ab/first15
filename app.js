function quoteSource(parentCheck, checkedVia) {
  if (checkedVia === "getxapi") return parentCheck === "matched"
    ? "Direct quote checked via GetXAPI" : "X search · direct quote checked via GetXAPI";
  if (parentCheck === "direct") return "Direct quote checked via FxTwitter";
  if (parentCheck === "search") return "X search · direct quote checked via FxTwitter";
  if (parentCheck === "matched") return "AnyAPI · author and quoted post matched via FxTwitter";
  if (parentCheck === "provider") return "AnyAPI only";
  return "";
}

function shortTime(s) {
  if (!s) return "0";
  if (s >= 86400) return (s / 86400).toFixed(1) + "d";
  if (s >= 3600) return +(s / 3600).toFixed(1) + "h";
  if (s < 60) return s + "s";
  if (s < 600 && s % 60) return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  return Math.round(s / 60) + "m";
}

// Keep the slider in elapsed seconds. Only the rate of automatic playback
// changes. Each distinct quote time gets a turn, including the final one.
function replayClock(quotes, repostCount = 0) {
  const times = [...new Set([0, ...quotes.map(q => q.delay)])];
  const end = times.at(-1);
  const intervals = times.length - 1;
  // Align every stop with all three speed increments, even at 4×.
  // Long user imports can have more events than fit into 500 frames.
  const stride = intervals ? Math.min(
    4 * Math.ceil(6 * Math.max(intervals, repostCount) / intervals),
    intervals <= 125 ? 4 * Math.floor(125 / intervals) : 500 / intervals,
  ) : 0;
  const frames = stride * intervals;
  function index(seconds) {
    let lo = 0, hi = intervals;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (times[mid] > seconds) hi = mid - 1;
      else lo = mid;
    }
    return lo;
  }
  function frameAt(seconds) {
    if (seconds >= end) return frames;
    const i = index(seconds);
    return stride * (i + (seconds - times[i]) / (times[i + 1] - times[i]));
  }
  function secondsAt(frame) {
    if (frame >= frames || !intervals) return end;
    const i = Math.floor(frame / stride);
    return times[i] + Math.floor((times[i + 1] - times[i]) * (frame - i * stride) / stride);
  }
  function advance(frame, speed) {
    // A manual seek or speed change may leave us between frame boundaries.
    const nextStop = stride >= 4 ? (Math.floor(frame / stride) + 1) * stride : frames;
    return Math.min(frames, nextStop, frame + speed);
  }
  function adjacent(seconds, direction) {
    const i = index(seconds);
    if (direction > 0) return times[i + 1] ?? end;
    return times[i] === seconds ? times[i - 1] ?? 0 : times[i];
  }
  return { end, frames, frameAt, secondsAt, advance, adjacent };
}

function timelineBins(quotes, duration) {
  const bins = Array.from({ length: 40 }, () => ({ count: 0 }));
  for (const { delay } of quotes) {
    const bin = bins[Math.min(39, Math.floor(delay * 40 / duration))];
    bin.count++;
    bin.first ??= delay;
  }
  return bins.filter((bin) => bin.count);
}

function sampleCoverage(launch, quotes) {
  const n = quotes.length;
  const total = launch.quoteCount;
  const count = Number.isSafeInteger(total) && total >= n && total > 0
    ? `${n} of ${total.toLocaleString("en-US")} reported quotes sampled`
    : `${n} sampled quote${n === 1 ? "" : "s"}`;
  if (!n) return { count, timing: "No quote data in this sample." };
  const first = quotes[0].delay;
  const hours = Math.floor(first / 3600);
  const minutes = Math.floor(first % 3600 / 60);
  const elapsed = hours >= 24
    ? `${Math.floor(hours / 24)}d ${hours % 24}h ${minutes}m`
    : hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m ${first % 60}s` : first + "s";
  const timing = "Earliest sampled quote +" + elapsed;
  return { count, timing, late: first > 1500 };
}

function utcLabel(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace("T", " ") + " UTC";
}

// Only explicit company roles use the team treatment. A contributor, partner or
// investor can have a public relationship without being on staff.
function affiliationKind(label) {
  if (!label || label === "Unknown") return "unknown";
  if (label === "Denies affiliation") return "denied";
  if (label === "Former team") return "former";
  if (label === "Official account") return "official";
  return [
    "Team", "Self-reported team", "Research", "Founder", "CEO", "VP",
    "Co-founder & CTO", "Co-founder", "Founder & CEO",
    "President", "Chief product officer", "President & co-founder", "CEO & co-founder", "Co-founder & CEO",
  ].includes(label) ? "team" : "external";
}

function affiliationText(label, company) {
  switch (label) {
    case "Official account": return `Official ${company} account`;
    case "Team": return `${company} team`;
    case "Self-reported team": return `Team at @${company} (self-reported)`;
    case "Self-reported investor": return `Investor in @${company} (self-reported)`;
    case "Angel investor": return `Angel investor in @${company}`;
    case "Self-reported ambassador": return `Ambassador for @${company} (self-reported)`;
    case "Former team": return `Former team member at @${company}`;
    case "Denies affiliation": return `Denies affiliation with @${company}`;
    case "Disclosed partnership": return `Disclosed partnership with @${company}`;
    case "Creative partner": return `Creative partner of @${company}`;
    case "Project contributor": return `Contributor to @${company}`;
    default: return `${label} · @${company}`;
  }
}

function hasAffiliation(label) {
  return !["unknown", "denied"].includes(affiliationKind(label));
}

// One creator can post several times. Count them once in each documented role.
function affiliationSummary(rows, relationship) {
  const groups = new Map();
  for (const q of rows) {
    const label = relationship(q);
    if (!hasAffiliation(label)) continue;
    const kind = affiliationKind(label);
    const group = kind === "external" ? label : kind;
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group).add(q.handle.toLowerCase());
  }
  const roles = [
    ["official", "official account"], ["team", "team member"], ["former", "former team member"],
    ["Angel investor", "angel investor"], ["Self-reported investor", "self-reported investor"],
    ["Self-reported ambassador", "ambassador"], ["Project contributor", "contributor"],
    ["Creative partner", "creative partner"], ["Disclosed partnership", "disclosed partner"],
  ];
  return roles.filter(([group]) => groups.has(group)).map(([group, noun]) => {
    const n = groups.get(group).size;
    return n + " " + noun + (n === 1 ? "" : "s");
  }).join(" · ");
}

function replayRows(quotes, seconds, { term, early, disclosuresOnly, saved }, hasDisclosure) {
  const rows = [];
  const seen = new Set();
  for (const q of quotes) {
    if (q.delay > seconds) continue;
    const handle = q.handle.toLowerCase();
    if (saved && !saved.has(handle)) continue;
    if (early && !saved) {
      if (seen.has(handle) || seen.size >= 25) continue;
      seen.add(handle);
    }
    if (!saved && disclosuresOnly && !hasDisclosure(q)) continue;
    if ((q.name + " " + q.handle).toLowerCase().includes(term)) rows.push(q);
  }
  return rows;
}

function installPickers(signal) {
  document.querySelectorAll(".picker > select").forEach((select) => installPicker(select, signal));
}

function installSearch(input, clear) {
  function reset() {
    input.value = "";
    input.focus({ preventScroll: true });
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  clear.onclick = reset;
  input.onkeydown = (event) => {
    if (event.key !== "Escape" || event.isComposing || !input.value) return;
    event.preventDefault();
    reset();
  };
}

function installDialog(dialog, close) {
  close.onclick = () => dialog.close();
  function onBackdrop(event) {
    if (event.target !== dialog) return false;
    const r = dialog.getBoundingClientRect();
    return event.clientX < r.left || event.clientX > r.right ||
      event.clientY < r.top || event.clientY > r.bottom;
  }
  // A text selection or swipe that ends outside the panel should leave it open.
  let startedOutside = false;
  dialog.addEventListener("pointerdown", (event) => {
    startedOutside = onBackdrop(event);
  });
  dialog.addEventListener("click", (event) => {
    if (startedOutside && onBackdrop(event)) dialog.close();
    startedOutside = false;
  });
}

function mountReport({
  launch,
  quotes,
  snapshotOnly = false,
  replies,
  reposts = launch.repostCount,
  reposters,
  demo,
  avatars = {},
  checks = {},
  company = launch.handle,
  profiles = {},
}, showLaunchMedia) {
  const events = new AbortController();
  function listen(type, handler) {
    document.addEventListener(type, handler, { signal: events.signal });
  }
  const $ = (selector) => document.querySelector(selector);
  listen("pointerdown", () => document.body.classList.add("pointer"));
  listen("keydown", () => document.body.classList.remove("pointer"));
  const paths = {
    map: "M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M2 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M16 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M11 7l-4.5 7.5 M13 7l4.5 7.5 M8 17h8",
    users:
      "M3 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2 M6 6.5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0 M16 3.5a3.5 3.5 0 0 1 0 6.5 M18 14q4 1 3.5 6",
    save: "M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5-7 5z",
    download: "M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
    external: "M6 18 18 6M6 6h12v12",
    info: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 16v-5m0-4v.4",
    plus: "M5 12h14M12 5v14",
    minus: "M5 12h14",
    fit: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
    views: "M4 20v-6m5 6V4m5 16V9m5 11v-8",
    likes: "M12 21C-8 9 6-2 12 7c6-9 20 2 0 14z",
    play: "M6 4v16l13-8z",
    pause: "M6 4h3v16H6zM15 4h3v16h-3z",
    x: "M3 3h5l13 18h-5z M3 21l7.5-8.5M21 3l-7.5 8.5",
  };
  function icon(key) {
    return (
      '<i><svg viewBox="0 0 24 24" fill="' +
      (["play", "pause"].includes(key) ? "currentColor" : "none") +
      '" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
      paths[key] +
      '"/></svg></i>'
    );
  }
  document.querySelectorAll("[data-icon]").forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
  const badge =
    '<svg viewBox="0 0 24 24" aria-label="Verified"><path fill="currentColor" d="M12 0l3 2 4 .5 1.5 3.6L23 9l-.8 3.5.5 3.5-3 2.2L18 22l-3.5-.2L12 24l-3-2-3.7-.3-1.6-3.5L1 16l.7-4L1 8l3-2 1.4-3.5L9 2z"/><path d="M7 12l3 3 7-7" stroke="#111" stroke-width="2.4" fill="none"/></svg>';
  const esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  const fmt = (n) => (n == null ? "—" : n.toLocaleString("en-US"));
  const clock = (s) =>
    "+" +
    (s >= 3600 ? Math.floor(s / 3600) + ":" : "") +
    [Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  const short = shortTime;
  const link = (q) => "https://x.com/" + q.handle + "/status/" + q.id;
  const missingPhotos = new Set();
  document.addEventListener("error", ({ target }) => {
    const handle = target.dataset?.portrait;
    if (!handle) return;
    missingPhotos.add(handle);
    target.outerHTML = portrait({ handle });
  }, { capture: true, signal: events.signal });
  const portrait = (q) => {
    if (Object.hasOwn(avatars, q.handle) && !missingPhotos.has(q.handle))
      return '<img draggable="false" alt="" data-portrait="' + q.handle + '" src="' + avatars[q.handle] + '">';
    const initials = q.handle.slice(0, 2).toUpperCase();
    const hue = Array.from(q.handle).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100%" height="100%" fill="hsl(${hue},23%,27%)"/><text x="50" y="64" text-anchor="middle" fill="white" font-size="40" font-weight="550" font-family="sans-serif">${initials}</text></svg>`;
    return '<img draggable="false" alt="" src="data:image/svg+xml,' + encodeURIComponent(svg) + '">';
  };
  const title = launch.title || launch.name || "@" + launch.handle;
  document.title = "LaunchReplay — " + title;
  $("#brandImage").innerHTML = portrait(launch);
  $("h1").innerHTML = demo
    ? esc(title)
    : `<a href="${link(launch)}" target="_blank" rel="noopener">${esc(title)} ${icon("external")}</a>`;
  const date = Date.parse(launch.createdAt);
  // Don't infer absolute dates for demos or local files with arbitrary IDs.
  const xClock = !demo && /^\d{15,20}$/.test(launch.id) &&
    Math.floor(date / 1000) === Math.floor(postMillis(launch.id) / 1000);
  function published(q) {
    if (q === launch) return date;
    if (!xClock || !/^\d{15,20}$/.test(q.id) || elapsedSeconds(q.id, launch.id) !== q.delay) return;
    return postMillis(q.id);
  }
  function publicationTime(q) {
    const ms = published(q);
    if (!Number.isFinite(ms)) return "";
    const local = new Date(ms).toLocaleString(undefined, {
      dateStyle: "medium", timeStyle: "long",
    });
    return `<div class="publication">${q === launch ? "Original post" : "Quote posted"} · <time datetime="${new Date(ms).toISOString()}">${utcLabel(ms)}</time>
      <small>Your time · ${esc(local)}</small></div>`;
  }
  const coverage = sampleCoverage(launch, quotes);
  const mix = repostMix({ launch, quotes, reposts, reposters });
  if (mix.count) {
    $(".feedHead h2").firstChild.textContent = "Activity ";
    const sort = $("#sort");
    sort.setAttribute("aria-label", "Sort activity");
    sort.insertAdjacentHTML("afterbegin", '<option value="mixed" selected>Mixed</option><option value="reposts">Reposts first</option>');
    sort.value = "mixed";
    $("#player small").textContent = "Quote replay";
  }
  installPickers(events.signal);
  const verified = quotes.filter((q) => ["matched", "search", "direct"].includes(checks[q.id]?.parentCheck)).length;
  $(".meta").innerHTML =
    '<span class="sourceHandle">' + icon("x") +
    "@" +
    launch.handle + "</span>" +
    (Number.isFinite(date)
      ? '<time datetime="' + new Date(date).toISOString() + '">' + utcLabel(date) + '</time>'
      : "") +
    (demo ? "<span>Fictional demo</span>" : `<span class="sampleCount">${coverage.count}</span>`) +
    (!demo && quotes.length
      ? `<span class="sampleTiming${coverage.late ? " late" : ""}">${coverage.timing}${coverage.late ? " · Earlier activity unknown" : ""}${verified ? " · " + verified + " verified" : ""}</span>`
      : "");
  const key = (q) => q.handle.toLowerCase();
  const launchStats = [
    [launch.views, "Post views"],
    [launch.likes, "Post likes"],
    [launch.quoteCount, "Reported quotes"],
    [reposts, "Reported reposts"],
    [replies, "Reported replies"],
  ]
    .filter(([value]) => Number.isSafeInteger(value))
    .map(([value, label]) => `<div><small>${label}</small>${fmt(value)}</div>`)
    .join("");
  const originalPost = `<div class="original">${profile(launch)}${publicationTime(launch)}<p>${esc(launch.body)}</p>
   ${launchStats ? '<div class="figures">' + launchStats + "</div>" : ""}
   ${demo ? "" : '<a class="boxed" href="' + link(launch) + '" target="_blank" rel="noopener">View on X ' + icon("external") + "</a>"}</div>`;
  quotes.forEach((q, i) => {
    q.i = i;
  });
  const maxViews = Math.max(1, ...quotes.map((q) => q.views));
  const excerpt = (q) =>
    esc(
      q.body
        .replace(/https?:\/\/\S+/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    );
  const storageKey = "first15:" + (demo ? "demo:" : "") + launch.id + ":";
  const notes = new Map(),
    saved = new Set(),
    savedAt = new Map();
  const creators = new Set(quotes.map(key));
  // Read each list separately so damaged notes cannot hide saved creators.
  function stored(name, valid) {
    try {
      const rows = JSON.parse(localStorage.getItem(storageKey + name) || "[]");
      return Array.isArray(rows) ? rows.filter(valid) : [];
    } catch {
      return [];
    }
  }
  const isPair = (row) => Array.isArray(row) && row.length === 2 && row.every((v) => typeof v === "string");
  let temporary = false; // Storage failed. Keep this tab's changes in memory.
  // Another tab may have saved since this page opened. Read again before each write.
  // Keep the full launch history when a refreshed snapshot omits creators.
  function loadSaved() {
    if (temporary) return;
    for (const list of [saved, notes, savedAt]) list.clear();
    for (const k of stored("saved", (k) => typeof k === "string")) saved.add(k);
    for (const [k, n] of stored("notes", isPair)) notes.set(k, n);
    for (const [k, at] of stored("savedAt", isPair))
      if (saved.has(k) && Number.isFinite(Date.parse(at))) savedAt.set(k, at);
  }
  loadSaved();
  const playback = replayClock(quotes, mix.count);
  const duration = playback.end || 1;
  const presets = [1500, 1800, 3600].filter((s) => s < duration);
  const rings = snapshotOnly || !quotes.length || mix.count ? [] :
    duration < 1100 || duration > 7200 ? [0.2, 0.45, 0.8].map((n) => Math.round(duration * n)) : presets;
  $("#windows").innerHTML = [...presets, duration]
    .map((s) => `<button data-jump="${s}">${s === duration ? "All" : short(s)}</button>`)
    .join("");
  $("#windows").hidden = snapshotOnly || (!presets.length && !mix.count);
  $("#steps").hidden = snapshotOnly || !playback.end;
  $("#track input").max = duration;
  for (const el of document.querySelectorAll("#track input,#play,#speed")) el.disabled = snapshotOnly || !playback.end;
  let tab = "map",
    seconds = duration,
    frame = playback.frames,
    speed = 1,
    timer,
    zoom = 1,
    panX = 0,
    panY = 0;
  const dialog = $("dialog"),
    range = $("#track input"),
    scene = $("#scene"),
    feed = $("#feed");
  function visible() {
    const mode = $("#sort").value;
    const sort = mode === "mixed" || mode === "reposts" ? "views" : mode;
    return quotes
      .filter((q) => q.delay <= seconds)
      .sort((a, b) =>
        sort === "delay" ? a.delay - b.delay : sort === "latest" ? b.delay - a.delay : b[sort] - a[sort],
      );
  }
  const proofFor = (q) => q.connection || checks[q.id]?.disclosure;
  const relationship = (q) => proofFor(q)?.label || "Unknown";
  const organization = (q) => proofFor(q)?.company || company;
  function sourceURL(q) {
    const proof = proofFor(q);
    if (proof?.url?.startsWith("https://")) return proof.url;
    if (proof?.source === "Profile") return "https://x.com/" + q.handle;
    return proof?.source === "Quote" ? link(q) : "";
  }
  function disclosureLabel(q, detail = false) {
    const proof = proofFor(q);
    const kind = affiliationKind(proof?.label);
    if (kind === "unknown") return "";
    const companyLabel = kind === "official" && proof.companyName ? proof.companyName : organization(q);
    const role = affiliationText(proof.label, companyLabel);
    if (!detail) return `<div class="affLabel" data-kind="${kind}">${esc(role)}</div>`;
    const url = sourceURL(q);
    const evidence = proof.evidence?.trim();
    return `<div class="affiliation" data-kind="${kind}">
      <span>${esc(role)}</span>
      ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(proof.source || "Source")} ↗</a>` : ""}
      ${evidence && evidence !== q.body.trim() ? `<small>“${esc(evidence)}”</small>` : ""}
    </div>`;
  }
  function profile(q) {
    return (
      portrait(q) +
      '<div><div class="name">' +
      esc(q.name) +
      (q.verified ? badge : "") +
      "</div><small>@" +
      q.handle +
      "</small></div>"
    );
  }
  function metrics(q) {
    const ms = published(q);
    return (
      '<div class="bottom">' +
      '<span title="' + (Number.isFinite(ms) ? "Quote posted " + utcLabel(ms) : "Time after launch") + '">' +
      clock(q.delay) +
      '</span><span title="Views">' +
      icon("views") +
      fmt(q.views) +
      '</span><span title="Likes">' +
      icon("likes") +
      fmt(q.likes) +
      "</span></div>"
    );
  }
  function saveButton(q, full = false) {
    const on = saved.has(key(q));
    return `<button class="save${full ? " boxed" : ""}" data-save="${q.i}" aria-pressed="${on}" title="${on ? "Unsave" : "Save"} @${q.handle}">${icon("save")}${full ? "<span>" + (on ? "Saved" : "Save creator") + "</span>" : ""}</button>`;
  }
  function showCount() {
    const count = [...saved].filter((handle) => creators.has(handle)).length;
    $("#count").textContent = count;
    $("#count").hidden = !count;
  }
  function savedLabel(q) {
    if (!saved.has(key(q))) return "";
    const at = savedAt.get(key(q));
    return at
      ? "Saved " + new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
      : "Save date not recorded";
  }
  function showSaved() {
    showCount();
    document.querySelectorAll("[data-save]").forEach((el) => {
      const q = quotes[el.dataset.save];
      const on = saved.has(key(q));
      el.setAttribute("aria-pressed", on);
      if (el.querySelector("span")) el.querySelector("span").textContent = on ? "Saved" : "Save creator";
      el.title = (on ? "Unsave" : "Save") + " @" + q.handle;
    });
    if (tab === "saved" && !dialog.open) renderTable();
  }
  function persist(q) {
    const on = !saved.has(key(q));
    loadSaved();
    if (on && !saved.has(key(q))) {
      saved.add(key(q));
      savedAt.set(key(q), new Date().toISOString());
    } else if (!on) {
      saved.delete(key(q));
      savedAt.delete(key(q));
    }
    try {
      localStorage.setItem(storageKey + "saved", JSON.stringify([...saved]));
      localStorage.setItem(storageKey + "savedAt", JSON.stringify([...savedAt]));
    } catch {
      temporary = true;
      $("#info span").textContent = "Temporary bookmarks";
    }
    showSaved();
    if (dialog.open && $("#noteArea")) {
      $("#noteArea").hidden = !on;
      $("#savedDate").textContent = savedLabel(q);
    }
  }
  window.addEventListener("storage", (event) => {
    if (event.key && !event.key.startsWith(storageKey)) return;
    loadSaved();
    showSaved();
  }, { signal: events.signal });
  function show(html) {
    stop();
    $("#detail").innerHTML = html;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  const repostIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l4-4 4 4M6 5v11a3 3 0 0 0 3 3h4M22 15l-4 4-4-4M18 19V8a3 3 0 0 0-3-3h-4"/></svg>';
  const repostDetails = snapshotOnly
    ? "X’s repost list gives no timestamps. Blue profiles show accounts in the archive."
    : "X’s repost list gives no timestamps. The replay reveals blue profiles evenly in list order. Only quotes have recorded times.";
  if (mix.count) {
    const bar = $("#mix");
    bar.hidden = false;
    bar.innerHTML = `<span class="quoteKey"></span>
      <button id="openReposts" aria-haspopup="dialog">${repostIcon}<span id="repostProgress"></span> <span aria-hidden="true">›</span></button>
      <small>${snapshotOnly ? "Repost times unknown" : "Repost reveal is illustrative · Times unknown"}</small>`;
    $("#openReposts").onclick = () => showReposts();
    $("#canvas").classList.add("mixed");
    $(".stats div small").textContent = "Quote authors";
  }
  function showReposts(person) {
    const rows = person ? [person] : mix.people;
    show(`<h2 id="detailTitle">${person ? "Reposted by" : "Reposts"}</h2>
      <p>Sample of ${mix.count} accounts from ${fmt(mix.total)} reported reposts. ${repostDetails}</p>
      <div class="repostPeople">${rows.map((p) => `<a href="https://x.com/${p.handle}" target="_blank" rel="noopener noreferrer">${portrait(p)}<span>${esc(p.name)}<small>@${p.handle}</small></span>${icon("external")}</a>`).join("")}</div>
      ${demo ? "" : `<a class="repostSource" href="${link(launch)}/retweets" target="_blank" rel="noopener noreferrer">View reposts on X ${icon("external")}</a>`}`);
  }
  function inspect(q) {
    const original = q === launch;
    const source = quoteSource(checks[q.id]?.parentCheck, checks[q.id]?.checkedVia);
    const title = `<div class="profile" id="detailTitle">${profile(q)}</div>`;
    show(`${demo ? title : `<a class="profileLink" href="https://x.com/${q.handle}" target="_blank" rel="noopener noreferrer">${title}</a>`}
  ${publicationTime(q)}
  ${original ? "" : disclosureLabel(q, true)}
  ${
    original
      ? launchStats
        ? '<div class="figures">' + launchStats + "</div>"
        : ""
      : `<div class="figures">
    <div><small>Followers</small>${fmt(q.followers)}</div>
    <div><small>Views</small>${fmt(q.views)}</div>
    <div><small>Likes</small>${fmt(q.likes)}</div>
    <div><small>After launch</small>${clock(q.delay)}</div></div>`
  }
  <p>${esc(q.body)}</p>
  ${Object.hasOwn(profiles, q.handle) && profiles[q.handle] !== proofFor(q)?.evidence ? `<div class="profileContext">Public profile · ${esc(profiles[q.handle])}</div>` : ""}
  <div class="detailActions">${original ? "" : saveButton(q, true)}
  ${demo ? "" : `<a href="${link(q)}" target="_blank" rel="noopener">View on X ${icon("external")}</a>`}</div>
  ${source ? `<small class="quoteSource">${esc(source)}</small>` : ""}
  ${
    original
      ? ""
      : `<div id="noteArea" ${saved.has(key(q)) ? "" : "hidden"}>
    <label for="notes">Private note</label>
    <textarea id="notes" rows="3" maxlength="800" placeholder="Why would you reach out to ${esc(q.name.split(" ")[0])}?">${esc(notes.get(key(q)) || "")}</textarea>
    <small id="status">Stored in this browser</small>
    <small id="savedDate">${savedLabel(q)}</small>
  </div>`
  }`);
    if (original) showLaunchMedia?.($("#detail p"));
    else {
      const noteCells = tab === "saved"
        ? Array.from(document.querySelectorAll("#table .note")).filter((cell) =>
          key(quotes[cell.dataset.open]) === key(q))
        : [];
      $("#notes").oninput = (e) => {
        loadSaved();
        notes.set(key(q), e.target.value);
        try {
          localStorage.setItem(storageKey + "notes", JSON.stringify([...notes]));
          $("#status").textContent = "Saved in this browser";
        } catch {
          temporary = true;
          $("#status").textContent = "Temporary note · Storage unavailable";
        }
        for (const cell of noteCells) cell.textContent = e.target.value;
      };
    }
  }
  installDialog(dialog, $("#close"));
  dialog.addEventListener("close", () => {
    dialog.querySelector("video")?.pause();
    if (dialog.isConnected && tab === "saved" && dialog.querySelector(".save[aria-pressed=false]"))
      renderTable();
  });
  $("#info").onclick = () =>
    show(`<h2 id="detailTitle">About this report</h2>
<p>${demo ? "Fictional demo. " : ""}${quotes.length} quote posts from ${creators.size} creators. ${Number.isSafeInteger(replies) ? "X reported " + fmt(replies) + " replies separately." : "Reply counts are separate."} ${snapshotOnly ? "This archive can include later posts. Open a quote to see when it was published." : "Empty periods can reflect missing quotes. The striped area precedes the earliest sampled quote."} Larger quote portraits indicate more views.</p>
<p>${mix.count ? repostDetails + " Quotes take priority in the 25 spots. The mixed feed alternates quotes and reposts. Sorting by time or engagement ranks quotes first. Creator stats and CSV cover quotes only." : snapshotOnly ? "The map shows up to 25 distinct quote authors. Positions do not indicate posting times." : "The dotted rings estimate quote times. Positions shift slightly to avoid overlap. The map shows up to the first 100 posts. The feed, totals and export cover all matching posts."}</p>
<p>Views and likes are snapshot counts. Missing X metrics may appear as zero.</p>
<p>${quotes.some((q) => checks[q.id]) ? `Public bios were available for ${quotes.filter((q) => checks[q.id]?.bioChecked).length} of ${quotes.length} posts. ` : ""}Open a creator to see the source for each role. The Affiliations filter includes former roles and partners, and excludes denials. Missing labels leave the relationship unknown. Quoting a post doesn’t establish payment.</p>
<p>${snapshotOnly ? "" : "Playback speeds through gaps between sampled quotes. The slider shows elapsed time since launch. Use the arrows to step through recorded quotes. "}Bookmarks apply to a creator’s posts in this launch. Notes stay in this browser when you unsave. Saved CSV exports include your notes.</p>`);
  function highlight(i) {
    document.querySelectorAll(".hot").forEach((el) => el.classList.remove("hot"));
    if (i != null)
      document.querySelectorAll('[data-id="' + i + '"]').forEach((el) => el.classList.add("hot"));
  }
  let feedLimit = 100, visibleQuotes = 0, visibleReposts = 0;
  const repostRows = mix.people.map((person, i) =>
    `<article class="repostRow" data-id="r${i}" data-reposter="${i}">
      <button class="who" aria-label="Reposted by @${person.handle}">${profile(person)}</button>
      <span class="repostTag">${repostIcon}Reposted</span>
    </article>`);
  function renderFeed(rows) {
    visibleQuotes = rows.length;
    $("#results").textContent = rows.length + visibleReposts;
    if (mix.count) {
      $(".quoteKey").textContent = rows.length + (rows.length === 1 ? " quote" : " quotes");
      $("#repostProgress").textContent = visibleReposts + " of " + mix.count + (mix.count === 1 ? " repost" : " reposts");
    }
    const quoteRows = rows.slice(0, feedLimit).map((q) =>
      `<article data-id="${q.i}"><button class="who" data-open="${q.i}">${profile(q)}</button>` +
      `${saveButton(q)}${disclosureLabel(q)}<p>${excerpt(q)}</p>${metrics(q)}</article>`);
    const activity = mix.count ? activityFeed(quoteRows, repostRows.slice(0, visibleReposts), $("#sort").value) : quoteRows;
    const empty = quotes.length
      ? `<div class="empty">No sampled quotes yet. Earlier activity is unknown.<br><button class="boxed" data-jump="${quotes[0].delay}">Jump to ${clock(quotes[0].delay)}</button></div>`
      : '<div class="empty">No direct quote posts in this snapshot.</div>';
    feed.innerHTML = (rows.length ? "" : empty) + activity.join("");
    if (rows.length > feedLimit) {
      const more = document.createElement("button");
      more.className = "boxed more";
      more.textContent = "Show more posts";
      more.onclick = () => {
        stop();
        const previous = feedLimit;
        feedLimit += 100;
        renderFeed(visible());
        feed.querySelectorAll(".who")[previous]?.focus({ preventScroll: true });
      };
      feed.append(more);
    }
  }
  listen("click", (e) => {
    const repost = e.target.closest("[data-reposter]");
    if (repost) return showReposts(mix.people[Number(repost.dataset.reposter)]);
    const save = e.target.closest("[data-save]");
    if (save) return persist(quotes[save.dataset.save]);
    const open = e.target.closest("[data-open],article");
    if (open?.tagName === "TR" && (e.target.closest("a, button") || window.getSelection()?.toString())) return;
    if (open) inspect(quotes[open.dataset.open ?? open.dataset.id]);
  });
  for (const box of [scene, feed]) {
    box.addEventListener("focusin", () => {
      if (timer) stop();
    });
    box.onmouseover = (e) => {
      if (matchMedia("(hover:hover) and (pointer:fine)").matches)
        highlight(e.target.closest("[data-id]")?.dataset.id);
    };
    box.onmouseleave = () => highlight(null);
    box.onfocusin = (e) => highlight(e.target.closest("[data-id]")?.dataset.id);
    box.onfocusout = () => highlight(null);
  }
  // Stretch the first minutes so quotes around launch are legible.
  const radius = (s) => Math.pow(s / duration, 0.44);
  let positions = [],
    bounds = "";
  function drawMap(rows, previousReposts = visibleReposts) {
    if (!quotes.length && !mix.count) {
      scene.innerHTML = originalPost;
      $("#canvas").classList.add("summaryOnly");
      return;
    }
    const w = scene.clientWidth,
      h = scene.clientHeight;
    const rx = w * 0.424,
      ry = h * 0.422;
    if (w + "x" + h !== bounds) {
      bounds = w + "x" + h;
      positions = layoutNodes([...quotes.slice(0, 100), ...mix.people], duration, w, h, !!mix.count);
    }
    updateKey();
    const marker = (m) => {
      const f = radius(m);
      const obstructed = positions.some(
        (p) => Math.abs(p.x) < p.size / 2 + 24 && Math.abs(p.y + f * ry) < p.size / 2 + 12,
      );
      return `<ellipse rx="${f * rx}" ry="${f * ry}" fill="none" stroke="#313336" stroke-dasharray="3 5"/>
    ${obstructed ? "" : `<text x="0" y="${-f * ry + 4}" text-anchor="middle" fill="#929599" stroke="#0c0d0e" stroke-width="8" paint-order="stroke">${short(m)}</text>`}`;
    };
    let lines = "",
      nodes = "";
    function addNode(person, index, repost = false) {
      const { x, y, size, hideLabel } = positions[repost ? quotes.length + index : index];
      const id = repost ? "r" + index : index;
      const type = repost ? " repost" + (index >= previousReposts ? " arriving" : "") : "";
      const action = repost ? "data-reposter" : "data-open";
      const label = repost ? "Reposted by @" + person.handle
        : `Read @${person.handle}, ${clock(person.delay)}, ${fmt(person.views)} views`;
      lines += `<path class="wire${type}" data-id="${id}" d="M0 0 L${x} ${y}" />`;
      nodes += `<button class="node${type}" data-id="${id}" ${action}="${index}" aria-label="${label}" style="left:calc(50% + ${x}px);top:calc(50% + ${y}px);--size:${size}px">${portrait(person)}${repost ? "<i>" + repostIcon + "</i>" : ""}<span ${hideLabel ? "hidden" : ""}>@${person.handle}</span></button>`;
    }
    for (const q of rows) if (q.i < positions.length) addNode(q, q.i);
    for (let i = 0; i < visibleReposts; i++) addNode(mix.people[i], i, true);
    scene.innerHTML = `<svg aria-hidden="true"><g transform="translate(${w / 2} ${h / 2})">${rings.map(marker).join("")}${lines}</g></svg>${nodes}
  <button class="node root" style="left:50%;top:50%" title="Original post">${portrait(launch)}<span>@${launch.handle}</span></button>`;
    $(".root").onclick = () => inspect(launch);
  }
  const observer = new ResizeObserver(() => {
    if (tab === "map") drawMap(visible());
  });
  observer.observe($("#viewport"));
  function transform() {
    scene.style.transform = "translate(" + panX + "px," + panY + "px) scale(" + zoom + ")";
    viewport.classList.toggle("zoomed", zoom > 1);
    $("#plus").disabled = zoom >= 2.5;
    $("#minus").disabled = zoom <= 0.5;
  }
  $("#plus").onclick = () => {
    zoom = Math.min(2.5, zoom + 0.25);
    transform();
  };
  $("#minus").onclick = () => {
    zoom = Math.max(0.5, zoom - 0.25);
    transform();
  };
  $("#fit").onclick = () => {
    zoom = 1;
    panX = panY = 0;
    transform();
  };
  const viewport = $("#viewport");
  viewport.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest("button")) return;
    if (e.pointerType === "touch" && zoom <= 1) return;
    viewport.setPointerCapture(e.pointerId);
    const x = e.clientX - panX,
      y = e.clientY - panY;
    viewport.onpointermove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      panX = ev.clientX - x;
      panY = ev.clientY - y;
      transform();
    };
  };
  viewport.onlostpointercapture = () => (viewport.onpointermove = null);
  function renderTimeline() {
    const first = quotes[0]?.delay;
    const gap = first > 0 && !demo
      ? `<div class="coverageGap" style="width:${100 * first / duration}%" aria-hidden="true"></div>`
      : "";
    if (gap) range.setAttribute("aria-description", coverage.timing + ". Earlier activity unknown.");
    const bins = timelineBins(quotes, duration);
    const peak = Math.max(1, ...bins.map((bin) => bin.count));
    $("#events").innerHTML = gap + bins
      .map(({ count, first }) =>
        `<span style="left:${100 * first / duration}%;height:${4 + (28 * count) / peak}px" data-time="${first}"></span>`)
      .join("");
    const divisions = Math.min(5, duration);
    $("#ticks").innerHTML = Array.from(
      { length: divisions + 1 },
      (_, i) => `<span style="left:${i * 100 / divisions}%">${short(Math.round(i * duration / divisions))}</span>`,
    ).join("");
  }
  function update(force = false) {
    $("output").textContent = clock(seconds);
    $("#previousQuote").setAttribute("aria-disabled", seconds <= 0);
    $("#nextQuote").setAttribute("aria-disabled", seconds >= duration);
    document
      .querySelectorAll("#windows button")
      .forEach((el) => el.setAttribute("aria-pressed", Number(el.dataset.jump) === seconds));
    range.value = seconds;
    range.setAttribute("aria-valuetext", clock(seconds) + (seconds < quotes[0]?.delay ? " · No sample yet" : ""));
    $("#track").style.setProperty("--progress", (seconds * 100) / duration + "%");
    document
      .querySelectorAll("[data-time]")
      .forEach((el) => el.classList.toggle("future", Number(el.dataset.time) > seconds));
    const seen = visibleQuotes;
    const nextReposts = mix.count ? revealedReposts(mix.count, frame, 0, playback.frames) : 0;
    if (
      !force &&
      nextReposts === visibleReposts &&
      (!seen || quotes[seen - 1].delay <= seconds) &&
      (seen === quotes.length || quotes[seen].delay > seconds)
    )
      return;
    const previousReposts = visibleReposts;
    visibleReposts = nextReposts;
    const rows = visible();
    $("#stepCount").textContent = rows.length + " / " + quotes.length;
    renderTotals(rows);
    renderFeed(rows);
    drawMap(rows, timer ? previousReposts : visibleReposts);
  }
  function updateKey() {
    $(".key").textContent = visibleQuotes > 100 ? "First 100 posts · All posts in feed"
      : timer ? "Playback speeds through gaps"
      : mix.count ? "Larger green portraits · More quote views" : "Larger portraits · More views";
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    $("#play").innerHTML = icon("play");
    $("#play").title = "Play replay";
    updateKey();
  }
  $("#play").onclick = () => {
    if (snapshotOnly) return;
    if (timer) return stop();
    if (!playback.end) return;
    if (seconds === duration) seek(0);
    $("#play").innerHTML = icon("pause");
    $("#play").title = "Pause replay";
    timer = setInterval(() => {
      frame = playback.advance(frame, speed);
      seconds = playback.secondsAt(frame);
      update();
      if (frame === playback.frames) stop();
    }, 50);
    updateKey();
  };
  $("#speed").onclick = (e) => {
    speed = speed === 4 ? 1 : speed * 2;
    e.currentTarget.textContent = speed + "×";
  };
  function seek(target) {
    if (snapshotOnly) return;
    stop();
    seconds = Math.min(duration, Math.max(0, target));
    frame = playback.frameAt(seconds);
    update();
    feed.scrollTop = 0;
  }
  range.oninput = () => seek(Number(range.value));
  $("#previousQuote").onclick = () => { if (seconds > 0) seek(playback.adjacent(seconds, -1)); };
  $("#nextQuote").onclick = () => { if (seconds < duration) seek(playback.adjacent(seconds, 1)); };
  $("#sort").onchange = () => {
    feedLimit = 100;
    renderFeed(visible());
    feed.scrollTop = 0;
  };
  listen("click", (e) => {
    const jump = e.target.closest("[data-jump]");
    if (!jump) return;
    seek(Number(jump.dataset.jump));
  });
  const search = $("[type=search]");
  installSearch(search, $(".clearSearch"));
  const searches = new Map();
  function renderTotals(rows) {
    $("#total").textContent = new Set(rows.map(key)).size;
    for (const key of ["views", "likes"])
      $("#" + key).textContent = rows.some((q) => q[key] == null)
        ? "—"
        : fmt(rows.reduce((acc, q) => acc + q[key], 0));
    $("#export").disabled = !rows.length;
    if (!quotes.length) for (const id of ["total", "views", "likes"]) $("#" + id).textContent = "—";
  }
  let order = "views",
    dir = -1;
  const firstButton = $("#firstCreators");
  const clearWindow = $("#clearWindow");
  clearWindow.onclick = () => {
    seconds = duration;
    frame = playback.frames;
    renderTable();
    search.focus({ preventScroll: true });
  };
  const disclosureButton = $("#disclosedCreators");
  const hasDisclosure = (q) => hasAffiliation(relationship(q));
  const disclosuresAvailable = quotes.some(hasDisclosure);
  let disclosuresOnly = false;
  disclosureButton.onclick = () => {
    disclosuresOnly = !disclosuresOnly;
    disclosureButton.setAttribute("aria-pressed", disclosuresOnly);
    renderTable();
  };
  let early = false, previousSort;
  firstButton.onclick = () => {
    early = !early;
    if (early) {
      previousSort = { order, dir };
      order = "delay";
      dir = 1;
    } else {
      ({ order, dir } = previousSort);
    }
    renderTable();
  };
  function tableRows() {
    const term = search.value.toLowerCase().trim().replace(/^@/, "");
    return replayRows(quotes, seconds, {
      term, early, disclosuresOnly, saved: tab === "saved" ? saved : null,
    }, hasDisclosure)
      .sort((a, b) =>
        a[order] == null ? Number(b[order] != null) : b[order] == null ? -1 : dir * (a[order] - b[order]),
      );
  }
  function renderTable() {
    const rows = tableRows();
    renderTotals(rows);
    const shortlist = tab === "saved";
    clearWindow.hidden = seconds === duration;
    clearWindow.textContent = (seconds % 60 || seconds >= 36000 ? clock(seconds) : short(seconds)) + " ×";
    clearWindow.title = "Show all times";
    clearWindow.setAttribute("aria-label", "Through " + clock(seconds) + ". Show all times");
    firstButton.hidden = shortlist;
    firstButton.textContent = creators.size > 25 ? "First 25 creators" : "Earliest";
    firstButton.setAttribute("aria-pressed", early);
    disclosureButton.hidden = shortlist || !disclosuresAvailable;
    $("#coverage").textContent = [
      !shortlist && early && creators.size > 25 && "Earliest sampled post per creator",
      affiliationSummary(rows, relationship),
    ].filter(Boolean).join(" · ");
    $(".listHead h2").textContent = shortlist ? "Saved creators" : "Creators";
    const labels = { delay: "After launch", followers: "Followers", views: "Quote views", likes: "Likes" };
    function sortHeading([key, label]) {
      const direction = order !== key ? "none" : dir === 1 ? "ascending" : "descending";
      const compact = { delay: "Time", views: "Views" }[key];
      const text = compact
        ? `<span class="wideLabel">${label}</span><span class="shortLabel">${compact}</span>`
        : label;
      return `<th aria-sort="${direction}"><button data-sort="${key}" aria-label="${label}">${text}</button></th>`;
    }
    const focused = document.activeElement;
    const rowIndex = $("#table").contains(focused) ? focused.closest("tbody tr")?.sectionRowIndex : null;
    $("#table").innerHTML = rows.length
      ? `<table>
    <thead><tr><th>Creator</th><th>${shortlist ? "Private note" : "Quote post"}</th>
      ${Object.entries(labels).map(sortHeading).join("")}
      <th aria-label="Bookmark"></th></tr></thead>
    <tbody>${rows
      .map(
        (q) => `<tr data-open="${q.i}">
      <td><button class="profile" data-open="${q.i}">${profile(q)}</button>${disclosureLabel(q)}${shortlist ? `<small class="savedDate">${savedLabel(q)}</small>` : ""}</td>
      <td><button class="excerpt${shortlist ? " note" : ""}" data-open="${q.i}"${shortlist ? ' aria-label="Edit note for @' + q.handle + '"' : ""}>${shortlist ? esc(notes.get(key(q)) || "") : excerpt(q)}</button></td>
      <td>${clock(q.delay)}</td><td>${fmt(q.followers)}</td>
      <td><span class="meter"><i style="width:${(100 * q.views) / maxViews}%"></i></span>${fmt(q.views)}</td>
      <td>${fmt(q.likes)}</td><td>${saveButton(q)}</td></tr>`,
      )
      .join("")}</tbody></table>`
      : `<div class="empty">${search.value ? "No creators found." : seconds < duration ? "No matching posts in this time window." : !shortlist ? disclosuresOnly ? "No affiliations in this selection." : "No direct quotes in this snapshot." : `${icon("save")}<h2>No saved creators yet</h2>Bookmark someone to keep their post and add a private note.<br><button class="boxed" id="browse">Browse creators</button>`}</div>`;
    if ($("#browse")) $("#browse").onclick = () => $('[data-tab="creators"]').click();
    if (rowIndex != null) {
      const target = focused.matches(".save") ? ".save" : ".profile";
      const next = $("#table tbody")?.rows[Math.min(rowIndex, rows.length - 1)];
      (next?.querySelector(target) || $("#browse") || search).focus({ preventScroll: true });
    }
  }
  search.oninput = renderTable;
  $("#table").onclick = (e) => {
    const key = e.target.closest("[data-sort]")?.dataset.sort;
    if (key) {
      if (creators.size <= 25) early = false;
      dir = order === key ? -dir : key === "delay" ? 1 : -1;
      order = key;
      renderTable();
      $('[data-sort="' + key + '"]').focus({ preventScroll: true });
    }
  };
  document.querySelectorAll("[data-tab]").forEach(
    (el) =>
      (el.onclick = () => {
        if (tab === el.dataset.tab) return;
        stop();
        if (tab !== "map") searches.set(tab, search.value);
        tab = el.dataset.tab;
        $("#export").lastChild.textContent = tab === "saved" ? "CSV with notes" : "Export CSV";
        $("nav [aria-current]").removeAttribute("aria-current");
        el.setAttribute("aria-current", "page");
        $("main").hidden = tab !== "map";
        $("#list").hidden = tab === "map";
        if (tab === "map") update(true);
        else {
          search.value = searches.get(tab) || "";
          renderTable();
        }
      }),
  );
  $("#export").onclick = () => {
    const rows = tab === "map" ? visible() : tableRows();
    const includeSource = quotes.some((q) => checks[q.id]?.parentCheck);
    const csv = [
      "Creator,Followers,Quote views,Likes,Delay in seconds,Post,Company handle,Affiliation,Source" +
        (includeSource ? ",Quote source" : "") +
        ",Launched at (UTC),Posted at (UTC)" +
        (tab === "saved" ? ",Saved at (UTC),Private note" : ""),
      ...rows.map((q) => {
        const columns = [q.handle, q.followers, q.views, q.likes, q.delay, demo ? "" : link(q)];
        columns.push(organization(q), relationship(q), sourceURL(q));
        if (includeSource) columns.push(quoteSource(checks[q.id]?.parentCheck, checks[q.id]?.checkedVia));
        for (const post of [launch, q]) {
          const ms = demo ? NaN : published(post);
          columns.push(Number.isFinite(ms) ? new Date(ms).toISOString() : "");
        }
        if (tab === "saved") columns.push(savedAt.get(key(q)) || "", notes.get(key(q)) || "");
        return columns.map((value) => {
          const text = String(value ?? "").replace(/^(\s*[=+@-])/, "'$1");
          return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
        }).join(",");
      }),
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "launchreplay-" + launch.handle + "-" + tab + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  showCount();
  if (snapshotOnly || !playback.end) $("#player").hidden = true;
  if (!quotes.length) {
    $(".feedHead .picker").hidden = true;
    $("#results").hidden = !mix.count;
    if (mix.count) $(".key").hidden = true;
  }
  renderTimeline();
  stop();
  update(true);
  return {
    show,
    stop,
    dispose() {
      stop();
      observer.disconnect();
      events.abort();
      if (dialog.open) dialog.close();
    },
  };
}
