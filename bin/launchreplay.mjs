#!/usr/bin/env node
import { mkdir, readFile, writeFile, lstat, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { compare } from "../lib/compare.mjs";
import { normalize } from "../lib/normalize.mjs";
import { render } from "../lib/report.mjs";
import { fetchLaunch } from "../lib/x.mjs";
import { parseArgs } from "node:util";

const help = `LaunchReplay · Analyze X launches locally

launchreplay analyze <file.json | X post URL> [--out report.html] [--json-out snapshot.json] [--force]
launchreplay compare <a.json> <b.json> [more.json ...]
launchreplay demo [--out report.html] [--force]

Only a live X URL uses X_BEARER_TOKEN. X may charge for reads.
Live analysis searches the first 25 minutes for up to 25 distinct creators.
--max-pages N   live only, 1–50 pages, up to 100 posts per page (default 5 for search, 1 for quote pages)
--quote-pages   use unbounded-time quote pages instead of launch-window search
--force         replace existing output files
--avatars DIR   embed matching local HANDLE.jpg avatars
Compare writes JSON to stdout. Reports open offline.`;

async function load(path) {
  const raw = await readFile(path, "utf8");
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("Invalid JSON in " + path);
  }
}
async function run() {
  const {
    values,
    positionals: [cmd, ...args],
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      out: { type: "string" },
      force: { type: "boolean" },
      avatars: { type: "string" },
      "max-pages": { type: "string" },
      "quote-pages": { type: "boolean" },
      "json-out": { type: "string" },
    },
  });
  if (values.help || !cmd) return console.log(help);
  if (cmd === "compare") {
    if (args.length < 2 || Object.keys(values).length)
      throw new Error("compare requires at least two JSON files and no flags");
    const data = await Promise.all(args.map(async (file) => normalize(await load(file))));
    return console.log(JSON.stringify(compare(data), null, 2));
  }
  if (!["analyze", "demo"].includes(cmd) || args.length !== (cmd === "demo" ? 0 : 1)) throw new Error(help);
  const input = args[0];
  const live = /^https?:/i.test(input);
  const id =
    live &&
    /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(?:[A-Za-z0-9_]{1,15}|i\/web)\/status\/(\d{1,19})\/?(?:[?#].*)?$/i.exec(
      input,
    )?.[1];
  if (live && !id) throw new Error("Expected https://x.com/handle/status/123");
  if (!live && values["quote-pages"]) throw new Error("--quote-pages requires an X URL");
  const maxPages = Number(values["max-pages"] ?? (values["quote-pages"] ? 1 : 5));
  if (
    !Number.isInteger(maxPages) ||
    maxPages < 1 ||
    maxPages > 50 ||
    (!live && values["max-pages"] !== undefined)
  )
    throw new Error("--max-pages requires an X URL and an integer from 1 to 50");
  const out = values.out ?? "report.html",
    json = values["json-out"];
  if (!/\.html$/i.test(out) || (json !== undefined && !/\.json$/i.test(json)))
    throw new Error("Expected .html and .json output paths");
  const paths = json ? [out, json] : [out];
  const source = !live && (await stat(input ?? new URL("../examples/demo.json", import.meta.url)));
  for (const path of paths) {
    if (input && !live && resolve(path) === resolve(input))
      throw new Error("Choose an output path distinct from the input");
    try {
      const existing = await lstat(path);
      if (
        !existing.isFile() ||
        existing.nlink > 1 ||
        (source && source.dev === existing.dev && source.ino === existing.ino)
      )
        throw new Error("Output must be an independent regular file");
      if (!values.force) throw new Error(path + " already exists. Choose a new path or use --force.");
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
    await mkdir(dirname(path), { recursive: true });
  }
  const raw = live
    ? await fetchLaunch(id, { token: process.env.X_BEARER_TOKEN, maxPages, quotePages: values["quote-pages"] })
    : await load(cmd === "demo" ? new URL("../examples/demo.json", import.meta.url) : input);
  const data = normalize(raw);
  if (live && !values["quote-pages"] && !data.quotes.length)
    console.warn("No direct quotes found in the launch window. Earlier activity is unknown.");
  if (raw.demo === true) data.demo = true;
  const html = render(data, values.avatars);
  const opts = { flag: values.force ? "w" : "wx", mode: 0o600 };
  if (json) await writeFile(json, JSON.stringify(data, null, 2) + "\n", opts);
  await writeFile(out, html, opts);
  console.log(
    out +
      " · " +
      data.quotes.length +
      " quote posts · " +
      new Set(data.quotes.map((q) => q.handle.toLowerCase())).size +
      " creators",
  );
}
run().catch((e) => {
  console.error("LaunchReplay:", e.message);
  process.exitCode = 1;
});
