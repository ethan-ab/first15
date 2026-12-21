# Contributing to LaunchReplay

Use Node.js 22 or newer and run commands from the repository root. LaunchReplay uses ES modules and has no dependencies. Skip the install step.

## Work offline

Save this synthetic example as `input.json` outside version control.

```json
{
  "launch": {"id":"100","handle":"demo","name":"Demo","body":"We shipped!"},
  "quotes": [
    {"id":"101","handle":"reader","name":"Reader","body":"Trying it today.",
     "delay":90,"likes":3,"views":120,"followers":450,"verified":false,"quotedId":"100"}
  ]
}
```

Keep IDs as strings. A launch may also include `title` and `createdAt`. Quote fields `verified` and `quotedId` are optional. Measure `delay` in seconds from launch, so 90 means one minute and 30 seconds.

```sh
node bin/first15.mjs analyze input.json --out report.html
node bin/first15.mjs compare a.json b.json
```

Inspect the HTML locally. Comparison takes two or more files in the same format and writes JSON to stdout. Keep diagnostics on stderr.

For live analysis, the CLI reads `X_BEARER_TOKEN` from the environment. Confirm authorization and expected charges before a live run. Replace the sample URL and set `--max-pages N` to limit pagination.

```sh
node bin/first15.mjs analyze https://x.com/handle/status/id --out report.html --max-pages 1
```

## Adding a launch preview

Run `npm run preview -- https://x.com/liquidai/status/2120947649994228088` with the original post URL. This looks up one public ID through FxTwitter and prints the preview fields after checking the ID and author. Copy those fields into the matching record in `site/recent.json` or `site/launches.json`. In the latter file, put any post text inside `launch.body`.

Keep the poster and MP4 together for GIFs. For text-only posts keep the original text. The existing `"preview":"title"` entries mark older Gridd records with no archived media or text. Check the original post for new entries. Run `npm run demo` to validate the catalog and inspect the card and launch page.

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
npm test
npm run build
npm run demo
```

## Install the optional agent skill

Copy the entire `skills/first15` directory into your agent's skills directory, such as `~/.codex/skills/first15` for Codex. Start a new session in this checkout and ask `$first15` to analyze a local file. The skill uses the CLI from the checkout.
