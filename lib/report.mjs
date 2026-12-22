import { readFileSync, lstatSync, existsSync } from "node:fs";
import { join } from "node:path";
import { normalize } from "./normalize.mjs";
import { isMediaPair, isPoster } from "./media.mjs";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url));
const css =
  read("style.css")
    .toString()
    .replace("dm-sans.woff2", "data:font/woff2;base64," + read("dm-sans.woff2").toString("base64")) +
  "\n" +
  read("interactions.css");
const template = read("lib/template.html")
  .toString()
  .replace("<!-- styles -->", () => "<style>/* " + read("dm-sans-LICENSE.txt") + " */\n" + css + "</style>");
const program = ["lib/post-time.mjs", "lib/reposts.mjs"]
  .map((file) => read(file).toString().replace(/^export /gm, "")).join("\n") + "\n" +
  read("lib/layout.js") + "\n" + read("lib/picker.js") + "\n" + read("app.js");

function portraits(dir, posts) {
  if (!dir) return {};
  const result = Object.create(null);
  let bytes = 0;
  for (const handle of new Set(posts.map((q) => q.handle))) {
    const file = join(dir, handle + ".jpg");
    if (!existsSync(file)) continue;
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.size > 512000 || (bytes += stat.size) > 8000000)
      throw new Error("Expected regular avatar files up to 512 KB each and 8 MB total");
    const raw = readFileSync(file);
    const mime =
      raw.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        ? "png"
        : raw[0] === 255 && raw[1] === 216
          ? "jpeg"
          : null;
    if (!mime) throw new Error("Expected PNG or JPEG for @" + handle);
    result[handle] = "data:image/" + mime + ";base64," + raw.toString("base64");
  }
  return result;
}
export function render(input, dir) {
  const clean = normalize(input);
  const payload = JSON.stringify({
    ...clean,
    demo: input.demo === true,
    ...(dir ? { avatars: portraits(dir, [clean.launch, ...clean.quotes]) } : {}),
  }).replaceAll("<", "\\u003c");
  return template.replace(
    "<!-- scripts -->",
    () =>
      '<script type="application/json" id="source">' +
      payload +
      "</script>\n<script>" +
      program +
      '\nmountReport(JSON.parse(document.getElementById("source").textContent));' +
      "</script>",
  );
}

// The hosted playground is built separately. Local reports never load the catalog.
export function playground(samples) {
  const catalog = samples.map((input) => {
    const report = normalize(input, { allowMissingMetrics: true });
    const { snapshot, capturedAt, poster, video, slug, seconds, reposts, replies, bookmarks, take, via, imageSource } = input;
    for (const kind of [via, imageSource])
      if (kind && !["gridd", "animatiq", "doomers", "fx"].includes(kind))
        throw new Error("Unknown launch source");
    for (const value of [seconds, reposts, replies, bookmarks])
      if (value != null && (!Number.isSafeInteger(value) || value < 0)) throw new Error("Invalid metric");
    if (capturedAt != null && (!Number.isFinite(Date.parse(capturedAt)) || snapshot !== capturedAt.slice(0, 10)))
      throw new Error("Invalid capture date for " + report.launch.id);
    if (video != null && !isMediaPair(poster, video))
      throw new Error("Expected an X video with a poster");
    if (slug && !/^[a-z0-9-]+$/.test(slug)) throw new Error("Invalid archive slug");
    const archivePoster = slug && poster === "https://kuchi-media.kalarislabs.com/previews/" + slug + ".jpg";
    const legacyTitle = input.preview === "title" && via === "gridd" && report.launch.title;
    const textPreview = poster == null && !seconds && !slug && (report.launch.body || legacyTitle);
    if (input.demo || !(archivePoster || isPoster(poster) || textPreview))
      throw new Error("Missing or invalid preview for " + report.launch.id + ". Run npm run preview -- <X post URL>.");
    if (poster?.includes("/tweet_video_thumb/") && !video)
      throw new Error("Missing GIF clip for " + report.launch.id + ". Run npm run preview -- <X post URL>.");
    const reposters = (input.reposters || []).map(({ handle, name }) => {
      if (typeof handle !== "string" || !/^\w{1,15}$/.test(handle) || typeof name !== "string")
        throw Error("Invalid repost account");
      return { handle, name };
    });
    const avatars = Object.create(null);
    for (const { handle } of [report.launch, ...report.quotes, ...reposters]) {
      const src = input.avatars?.[handle];
      if (!src) continue;
      if (
        !/^https:\/\/pbs\.twimg\.com\/profile_images\/[\w/-]+\.(?:jpe?g|png)$/i.test(src) &&
        src !== "https://unavatar.io/x/" + handle + "?fallback=false"
      )
        throw new Error("Invalid profile image");
      avatars[handle] = src;
    }
    const verifiedEarly = input.verifiedEarly || [];
    for (const [id, handle] of verifiedEarly) {
      if (!/^\d{15,20}$/.test(id) || !/^\w{1,15}$/.test(handle)) throw Error("Invalid early quote link");
    }
    const profiles = Object.create(null);
    const checks = Object.create(null);
    for (const quote of report.quotes) {
      const check = input.checks?.[quote.id];
      if (!check) continue;
      const record = { bioChecked: check.bioChecked === true };
      if (["getxapi", "anyapi"].includes(check.checkedVia)) record.checkedVia = check.checkedVia;
      if (check.parentCheck !== undefined) {
        if (!["matched", "provider", "search"].includes(check.parentCheck))
          throw Error("Invalid quote parent check");
        record.parentCheck = check.parentCheck;
      }
      if (check.disclosure) {
        const { label, source, evidence } = check.disclosure;
        if (
          !["Profile", "Quote"].includes(source) ||
          typeof evidence !== "string" ||
          ![
            "Self-reported team",
            "Self-reported investor",
            "Self-reported ambassador",
            "Disclosed partnership",
            "Denies affiliation",
            "Project contributor",
            "Former team",
            "Creative partner",
          ].includes(label)
        )
          throw Error("Invalid disclosure");
        record.disclosure = { label, source, evidence };
      }
      checks[quote.id] = record;
    }
    for (const { handle } of report.quotes) {
      if (typeof input.profiles?.[handle] === "string") profiles[handle] = input.profiles[handle];
    }
    return {
      ...report,
      ...(input.review ? { review: { original: input.review.original, search: input.review.search } } : {}),
      snapshot,
      capturedAt,
      ...(legacyTitle && textPreview ? { preview: "title" } : {}),
      poster,
      video,
      slug,
      seconds,
      reposts,
      ...(reposters.length ? { reposters } : {}),
      replies,
      bookmarks,
      take,
      ...(input.funding === true ? { funding: true } : {}),
      ...(verifiedEarly.length ? { verifiedEarly } : {}),
      avatars,
      via,
      imageSource,
      profiles,
      checks,
    };
  });
  const json = JSON.stringify(catalog).replaceAll("<", "\\u003c");
  const validator = read("lib/normalize.mjs")
    .toString()
    .replace("export function normalize", "function normalize");
  // Inline the same evidence tables and matcher used by the offline tests.
  const verifier = ["lib/media", "site/organizations", "site/roles", "site/verify"]
    .map((file) => read(file + ".mjs").toString()
      .replace(/^import .* from "(?:\.\/(?:organizations|roles)|\.\.\/lib\/(?:media|post-time|reposts))\.mjs";$/gm, "")
      .replace(/^export /gm, ""))
    .join("\n");
  return template
    .replace(
      "<title>LaunchReplay</title>",
      `<title>LaunchReplay — Launch library</title>
    <meta name="description" content="Study real product launches on X. Explore launch videos, announcement breakdowns, engagement benchmarks and sampled quote replays.">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="LaunchReplay">
    <meta property="og:title" content="LaunchReplay — Replay the first minutes of a launch on X">
    <meta property="og:description" content="2,600+ product launches on X. Replay who quoted each one first, read what they wrote and find creators who cover launches in your space.">
    <meta property="og:url" content="https://ethan-ab.github.io/launchreplay/">
    <meta property="og:image" content="https://raw.githubusercontent.com/ethan-ab/launchreplay/main/docs/social-card.jpg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="LaunchReplay — Replay the first minutes of a launch on X">
    <meta name="twitter:description" content="2,600+ product launches on X. Replay who quoted each one first, read what they wrote and find creators who cover launches in your space.">
    <meta name="twitter:image" content="https://raw.githubusercontent.com/ethan-ab/launchreplay/main/docs/social-card.jpg">
    <meta name="referrer" content="no-referrer">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; connect-src https://api.fxtwitter.com; media-src https://video.twimg.com; img-src data: https://kuchi-media.kalarislabs.com https://pbs.twimg.com https://unavatar.io; base-uri 'none'; form-action 'none'">
    <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 30'%3E%3Cpath fill='%23c0fa80' d='M1 27 12 3h7L8 27zm10 0L22 3h7L18 27zm10 0 7.5-16.5h7L28 27z'/%3E%3C/svg%3E">`,
    )
    .replace("<body>", '<body><div id="playground">')
    .replace(
      "<!-- scripts -->",
      () => `</div><style>${read("site/playground.css")}</style>
    <script type="application/json" id="catalog">${json}</script>
    <script>${validator}\n${program}\n${verifier}\n${read("site/playground.js")}</script>`,
    );
}
