# LaunchReplay CLI

## Create a report

Use Node.js 22 or later. The CLI has no runtime dependencies.

```sh
git clone https://github.com/ethan-ab/launchreplay.git
cd launchreplay
node bin/launchreplay.mjs analyze examples/demo.json --out reports/demo.html
```

Open the resulting HTML file. Use the timeline to replay the launch, click a portrait to read a quote, or switch to **Creators** to sort posts by time, views, likes and follower count. Save creators and add notes for later.

- Earlier posts sit closer to the center. The time scale expands the early minutes and adjusts positions to reduce collisions. Click a post for the exact delay.
- The map draws the first 100 posts. The feed loads more in groups of 100. Totals and CSV cover the full selection. Several posts can belong to one creator.
- Saved creators and notes are scoped to a launch in the current browser. Storage availability for local files varies. Each save records its date. Creators saved before dates were recorded have none. Export the Saved CSV to keep notes, save dates and UTC post times. Unbookmarking retains the note locally.

## Use your own data

Pass a local snapshot following the [input format](input.md). Use string IDs and delays in seconds. A report can contain up to 5,000 quote posts. When only aggregate launch counts are available, the report shows the original post and explains the missing quote data.

To include portraits you have permission to share, add `--avatars path/to/directory`. LaunchReplay reads only matching `HANDLE.jpg` filenames containing JPEG or PNG images, up to 512 KB each and 8 MB total. Otherwise it generates initials. Reports embed all included post data and portraits, even when filtered. Review them before sharing.

## Fetch from X

Supply `X_BEARER_TOKEN` through your environment. Keep it out of the repo and command line. Replace the example URL with a real launch. X may charge for [post lookup](https://docs.x.com/x-api/posts/get-post-by-id) and [quote retrieval](https://docs.x.com/x-api/posts/get-quoted-posts).

```sh
node bin/launchreplay.mjs analyze https://x.com/handle/status/123 \
  --max-pages 5 --out reports/launch.html --json-out reports/launch.json
```

By default the CLI looks up the launch, then searches its first 25 minutes with the [`quotes_of_tweet_id:` operator](https://docs.x.com/x-api/posts/search/integrate/operators). It uses [recent or full-archive search](https://docs.x.com/x-api/posts/search/introduction) depending on the launch date. Older posts require full-archive access. X may charge for search. The CLI keeps up to 25 distinct creators, sorted by the earliest matching post returned for each. Search results can be incomplete.

Search follows pagination even when a page is short or already contains 25 creators. The default allows up to five pages of 100 posts each. Set `--max-pages` from 1 to 50 to control potential X charges. A warning indicates a page limit, a repeated cursor or partial response. Use `--quote-pages` for ordinary quote pages without a time window or creator limit. This mode defaults to one page and can return only recent posts. Existing files are protected unless you specify `--force`. Reuse the JSON snapshot to avoid repeating the lookup.

## Compare launches

```sh
node bin/launchreplay.mjs compare reports/launch-a.json reports/launch-b.json > reports/overlap.json
```

The CLI ranks creators by distinct launches and then median views. Each row includes the number of distinct launch accounts, median delay in seconds and source links. Two launches by the same account count as two launches and one brand. Handles are matched case-insensitively. Duplicate post IDs use the first snapshot.

## Interpretation

LaunchReplay analyzes direct quotes. It excludes self-quotes by the launch account, unrelated parent IDs and duplicates. Pagination limits, private or deleted posts, partial API results and missing author data can affect coverage. Missing public metrics may appear as zero. Views are snapshot counts, not unique reach. Recurrence alone does not establish sponsorship or coordination.
