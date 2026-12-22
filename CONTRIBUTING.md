# Contributing to LaunchReplay

Use Node.js 22 or newer and run commands from the repository root. LaunchReplay uses ES modules and has no dependencies. Skip the install step.

## Start here

1. Fork the repository, clone your fork and create a branch from `main`.
2. Run `npm run build` and open `dist/LaunchReplay.html` to try the fictional example.
3. For library changes, run `npm run demo` and open `dist/site/index.html`. The build works offline. Opening the library can load remote media.
4. Reproduce the behavior with a small fixture. Run a focused test with, for example, `node --test test/cli.test.mjs`.

## Where to make changes

| Area | Start with |
| --- | --- |
| Commands and live X requests | [CLI entry point](bin/launchreplay.mjs), [X client](lib/x.mjs) |
| Snapshot validation and comparisons | [Normalizer](lib/normalize.mjs), [comparison](lib/compare.mjs), [input schema](docs/input.schema.json) |
| Offline reports | [HTML renderer](lib/report.mjs), [template](lib/template.html), [interactions](app.js), [styles](style.css) |
| Public library | [Catalog](site/catalog.mjs), [verification](site/verify.mjs), [interface](site/playground.js), [audit](site/audit.mjs) |

Use the [minimal JSON example](docs/input.md) or [fictional launch](examples/demo.json) for offline work. Keep comparison JSON on stdout and diagnostics on stderr. Live X requests are optional and can incur charges. See the [CLI guide](docs/cli.md#fetch-from-x).

## Adding a launch preview

Run `npm run preview -- https://x.com/liquidai/status/2120947649994228088` with the original post URL. This looks up one public ID through FxTwitter and prints the preview fields after checking the ID and author. Copy those fields into the matching record in `site/recent.json` or `site/launches.json`. In the latter file, put any post text inside `launch.body`.

Keep the poster and MP4 together for GIFs. For text-only posts keep the original text. The existing `"preview":"title"` entries mark older Gridd records with no archived media or text. Check the original post for new entries. Run `npm run demo` to validate the catalog and inspect the card and launch page.

## Refreshing early quotes

The map limit is applied after combining all search results and archived quotes. Keep every verified early post in the cache, including second posts by the same author.

Before publishing a video, compare its original post ID, timestamp, author and video attachment with the source. Record the outcome under its post ID in `site/video-review.json`. Set `original` to true only for a matching original. Use `search` values described in [the library guide](docs/library.md#quotes-and-reposts). A search result alone cannot verify a quote. Check the exact parent and author before storing a record, including posts shown only in the archive. Keep unavailable or conflicting records outside the published catalog. `npm run build` checks the review fields and rejects unverified quote records.

For a public search adapter, use `searchWindows(catalog)` and `collectWindows(queue, search, checkpoint)` from `scripts/early-windows.mjs`. The async search callback receives a public X URL and a batch of non-overlapping launch windows. Return the visible post IDs as decimal strings, newest first. Return an empty array only for a confirmed empty search. Throw on errors, interrupted requests and rate limits. The checkpoint callback receives the remaining queue, finished launch IDs and a map of candidate IDs by launch. Persist candidates before advancing the queue. An unfinished window stays in the queue even when a short page contains only one result. These IDs are candidates, not verified evidence.

Save public FxTwitter responses outside version control under the requested status IDs, for example `reports/quotes/2133231310063706439.json`. Run the following offline checks from the repository root.

```sh
node scripts/refresh-early.mjs reports/quotes
node scripts/refresh-early.mjs reports/quotes --apply
npm test
npm run demo
```

The importer checks IDs, original references, timestamps, author identity and the time window before merging. Existing post IDs are deduplicated. A rerun with the same files leaves the result unchanged. Review the audit’s verified early post and author totals independently of the displayed sample size.

The importer also checks existing quotes beyond the first 25 minutes when a cached response is available. If a post conflicts with its archived attribution, the command lists the quote and launch IDs and stops before writing either file. Check the original and the quoted parent before correcting the archive. Keep unavailable posts separate from confirmed conflicts.

## Refreshing launch metrics

```sh
node scripts/refresh-metrics.mjs reports/metrics.jsonl
node scripts/refresh-metrics.mjs reports/metrics.jsonl --apply
```

The first command sends each public post ID to FxTwitter and stores the counts with the time they were read. Run it again to retry failures or resume. The second writes them to `site/recent.json` and `site/launches.json`. Use a new cache file for each refresh. Never enter a `capturedAt` by hand.

## Before opening a pull request

- Add offline tests for changed behavior. Use synthetic data and mock network calls. Escape untrusted post content in HTML.
- Keep secrets, private inputs, and personal reports out of commits, logs, and issue attachments. Avoid paid actions and unsolicited outreach.
- Describe observed patterns and collection limits. Avoid causal claims.
- Run the checks below and include the results alongside a short description of the change. Generated HTML stays outside version control.

```sh
npm run check
```

This runs the offline tests, builds both outputs and tests both commands from a packed tarball. CI checks Node.js 22 and 24. A successful push to `main` publishes only `dist/site` to GitHub Pages.

## Install the optional agent skill

Copy the entire `skills/launchreplay` directory into your agent's skills directory, such as `~/.codex/skills/launchreplay` for Codex. Start a new session in this checkout and ask `$launchreplay` to analyze a local file. The skill uses the CLI from the checkout.
