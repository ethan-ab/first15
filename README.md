# LaunchReplay

[![Tests and Pages](https://github.com/ethan-ab/launchreplay/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/ethan-ab/launchreplay/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-31734a)](LICENSE)

Replay the first minutes of a launch on X. See who quoted the announcement, read what they wrote, and compare launches to find creators who covered more than one.

**[Browse the library](https://ethan-ab.github.io/launchreplay/)** · [Replay Treg’s launch](https://ethan-ab.github.io/launchreplay/#replay/2134967586010054736) · [Download the audit CSV](https://ethan-ab.github.io/launchreplay/launch-audit.csv)

[![LaunchReplay library with launch previews, date filters and engagement counts](docs/library.png)](https://ethan-ab.github.io/launchreplay/)

## Try a replay

Open the [sample replay](https://ethan-ab.github.io/launchreplay/#replay/2134967586010054736) and drag the timeline to the first two minutes. Select a portrait to read the quote, then open **Creators → Earliest** to see each account’s first sampled post.

Library replays cover the first 25 quotes we found for a launch, one per creator, however long they took to appear. Open the quote count to see the posts behind the map. When there are fewer than 25, repost accounts fill the free spots in blue. X doesn’t publish repost times. If X reports fewer than 25 quotes and reposts in total, the replay shows what exists.

The [missing early data filter](https://ethan-ab.github.io/launchreplay/#gaps) lists videos with no known quote in the first 25 minutes.

## Run offline

You need **Node.js 22 or newer**. The example uses fictional data and requires no install step, API key or X account.

```sh
git clone https://github.com/ethan-ab/launchreplay.git
cd launchreplay
npm run build
```

Open `dist/LaunchReplay.html` in your browser. The report is a single file you can keep offline. It embeds all input posts and any included portraits, so review it before sharing.

## Analyze your own launches

Save a [JSON snapshot](docs/input.md) as `reports/launch.json`, or start with [the example](examples/demo.json). Use string IDs and measure quote delays in seconds.

```sh
node bin/launchreplay.mjs analyze reports/launch.json --out reports/launch.html
```

With two or more snapshots, compare creators by launch count, median views and time to quote.

```sh
node bin/launchreplay.mjs compare reports/launch.json reports/second.json > reports/overlap.json
```

Local files stay on your device. [Fetching from X](docs/cli.md#fetch-from-x) requires an environment token and may incur charges. The [browser verifier](docs/library.md#find-up-to-25-early-creators) sends public post IDs to FxTwitter.

Previously called **First15**. The `first15` CLI alias and existing browser storage keys still work. Update bookmarks to [the new library URL](https://ethan-ab.github.io/launchreplay/).

## Documentation

| Goal | Guide |
| --- | --- |
| Explore the archive and interpret coverage | [Library, sources and sampling](docs/library.md) |
| Create reports, collect quotes or compare launches | [CLI guide](docs/cli.md) |
| Prepare a snapshot | [Input format](docs/input.md) · [JSON Schema](docs/input.schema.json) |
| Review the original import checks | [20-launch validation](docs/validation.md) |
| Use an agent | [Install the optional skill](CONTRIBUTING.md#install-the-optional-agent-skill) |

## Contributing

Run `npm run demo` to build the library at `dist/site/index.html`. Run `npm run check` to test the code, build both outputs and verify the packaged CLI. See [Contributing](CONTRIBUTING.md) for a code map and instructions for correcting launch data.

## License and credits

The code is [MIT licensed](LICENSE). DM Sans uses the [SIL Open Font License](dm-sans-LICENSE.txt). The library includes reformatted [Gridd](https://gridd.agency/launches) data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Third-party posts and media retain their respective rights. See [data sources and coverage](docs/library.md#data-sources-and-coverage) for attribution and collection details.

[Excalidraw](https://github.com/excalidraw/excalidraw) inspired the local file workflow.
