# First15

See who quoted an X launch, what they wrote and how soon they posted. Compare launches to find creators who show up repeatedly.

**[Open the playground](https://ethan-ab.github.io/first15/)** · [Download the offline demo](https://github.com/ethan-ab/first15/releases/latest/download/First15.html) · [Input format](docs/input.md)

Click the launch title to choose from five fictional examples, then press play. **Analyze your own** opens a JSON snapshot directly in your browser. The file stays on your device. Pasting an X URL generates a local CLI command. The site never asks for API keys.

![Launch replay with creator positions, quote posts and a timeline](docs/launch-map.png)

## Create a report

Use Node.js 22 or later. The CLI has no runtime dependencies.

```sh
git clone https://github.com/ethan-ab/first15.git
cd first15
node bin/first15.mjs analyze examples/demo.json --out reports/demo.html
```

Open the resulting HTML file. Use the timeline to replay the launch, click a portrait to read a quote, or switch to **Creators** to sort posts by time, views, likes and follower count. Save creators and add notes for later.

- Earlier posts sit closer to the center. The time scale expands the early minutes and adjusts positions to reduce collisions. Click a post for the exact delay.
- The map draws the first 100 posts. The feed loads more in groups of 100. Totals and CSV cover the full selection. Several posts can belong to one creator.
- Saved creators and notes are scoped to a launch in the current browser. Storage availability for local files varies. Export the Saved CSV to keep notes. Unbookmarking retains the note locally.

### Use your own data

Pass a local snapshot following the [input format](docs/input.md). Use string IDs and delays in seconds. A report can contain up to 5,000 quote posts. When only aggregate launch counts are available, the report shows the original post and explains the missing quote data.

To include portraits you have permission to share, add `--avatars path/to/directory`. First15 reads only matching `HANDLE.jpg` filenames containing JPEG or PNG images, up to 512 KB each and 8 MB total. Otherwise it generates initials. Reports embed all included post data and portraits, even when filtered. Review them before sharing.

### Fetch from X

Supply `X_BEARER_TOKEN` through your environment. Keep it out of the repo and command line. Replace the example URL with a real launch. X may charge for [post lookup](https://docs.x.com/x-api/posts/get-post-by-id) and [quote retrieval](https://docs.x.com/x-api/posts/get-quoted-posts).

```sh
node bin/first15.mjs analyze https://x.com/handle/status/123 \
  --max-pages 1 --out reports/launch.html --json-out reports/launch.json
```

One launch lookup plus up to one page of 100 quotes is the default. Set `--max-pages` between 1 and 50. This limits requests, not charges. Existing files are protected unless you specify `--force`. Reuse the JSON snapshot to avoid repeating the lookup.

### Compare launches

```sh
node bin/first15.mjs compare reports/launch-a.json reports/launch-b.json > reports/overlap.json
```

The CLI ranks creators by distinct launches and then median views. Each row includes the number of distinct launch accounts, median delay in seconds and source links. Two launches by the same account count as two launches and one brand. Handles are matched case-insensitively. Duplicate post IDs use the first snapshot.

## Interpretation

First15 analyzes direct quotes. It excludes self-quotes by the launch account, unrelated parent IDs and duplicates. Pagination limits, private or deleted posts, partial API results and missing author data can affect coverage. Missing public metrics may appear as zero. Views are snapshot counts, not unique reach. Recurrence alone does not establish sponsorship or coordination.

[20-launch validation](docs/validation.md) · [Agent skill](skills/first15/SKILL.md) · [Contributing](CONTRIBUTING.md)

## Development

```sh
npm test
npm run build
npm run demo
```

The build produces a single offline report at `dist/First15.html`. The demo command builds the playground at `dist/site/index.html`. Open either file directly. CI tests Node 22 and 24 before publishing only `dist/site` to GitHub Pages from `main`.

The sample picker takes inspiration from [Mermaid Live Editor](https://mermaid.live/edit). [Excalidraw](https://github.com/excalidraw/excalidraw) inspired the local file workflow.

## License

[MIT](LICENSE) for the code. DM Sans is included under the [SIL Open Font License](dm-sans-LICENSE.txt). Third-party posts and images retain their respective rights.
