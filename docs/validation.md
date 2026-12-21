# Launch validation · v0.1.0

Tested December 21, 2026 using [Kuchi’s launch archive](https://kuchi.kalarislabs.com/videos). The archive gives original posts and aggregate metrics. It does not include individual quote posts. Each source link below identifies a separate X launch.

For each of 20 launches, the local CLI round-tripped the title, account, ID, post excerpt, date and aggregate metrics into an offline report. In a separate run, the same CLI processed synthetic posts at each archived quote volume, for 6,181 test rows. All 40 reports passed local DOM checks for their respective states, including aggregate metrics, timeline geometry without invalid coordinates, feed counts and view totals. These tests do not establish completeness of X retrieval.

| Launch on X | Snapshot date | Reported quotes | Import | Synthetic volume |
|---|---|---:|---|---|
| [Claude — Whiteboards, Sheets and Data](https://x.com/claudeai/status/2120206365759094857) | 2026-11-10 | 1,467 | Pass | Pass |
| [Grok Bot — Search, Read & Monitor X](https://x.com/bot/status/2107949161878606089) | 2026-10-28 | 1,162 | Pass | Pass |
| [Notion — One Shared Brain for Every Agent](https://x.com/NotionHQ/status/2118059335930744999) | 2026-11-06 | 528 | Pass | Pass |
| [Poke — iMessage AI Assistant](https://x.com/interaction/status/2062575428213285352) | 2026-10-28 | 442 | Pass | Pass |
| [Cursor — Computer Use](https://x.com/cursor_ai/status/2113661506634305834) | 2026-10-28 | 441 | Pass | Pass |
| [HeyClicky — AI Desktop Buddy](https://x.com/FarzaTV/status/2041314633978659092) | 2026-11-13 | 420 | Pass | Pass |
| [Claude Managed Agents — Dynamic Workflows](https://x.com/ClaudeDevs/status/2108591328732856655) | 2026-11-06 | 286 | Pass | Pass |
| [Strawberry 1.0](https://x.com/charles_maddock/status/2114659351470247986) | 2026-10-28 | 221 | Pass | Pass |
| [Vida — Desktop Agent](https://x.com/vida_agent/status/2069718855551955194) | 2026-10-27 | 198 | Pass | Pass |
| [Krea 3](https://x.com/krea_ai/status/2112567020353102324) | 2026-10-27 | 165 | Pass | Pass |
| [Terminus Notes — Open-Source Notes](https://x.com/WinstonGu_/status/2117336804705927410) | 2026-11-06 | 129 | Pass | Pass |
| [Synthesia — Syren](https://x.com/vriparbelli/status/2107850981614489957) | 2026-10-27 | 107 | Pass | Pass |
| [Eleven Realtime](https://x.com/ElevenLabs/status/2112550782063247521) | 2026-10-27 | 105 | Pass | Pass |
| [Arcads — Mark](https://x.com/arcads_ai/status/2084611105528115415) | 2026-10-27 | 96 | Pass | Pass |
| [Photon — iMessage Agent](https://x.com/danieltian/status/2067327329161064688) | 2026-11-10 | 88 | Pass | Pass |
| [Treg × Jev — Social API](https://x.com/treg_ai/status/2118660249150427243) | 2026-11-06 | 75 | Pass | Pass |
| [Instinct](https://x.com/instinct_xyz/status/2110439790961442825) | 2026-10-27 | 74 | Pass | Pass |
| [Hermes — Profile Builder](https://x.com/NousResearch/status/2064760263224504719) | 2026-10-27 | 68 | Pass | Pass |
| [Kombai 2.0](https://x.com/Dipanjan_Dey/status/2061825199247614316) | 2026-10-27 | 66 | Pass | Pass |
| [Vercel — Run Your Backend](https://x.com/vercel/status/2110786348131258456) | 2026-10-28 | 43 | Pass | Pass |

## Reproduce the CLI checks

Download the public [metadata JSON](https://kuchi.kalarislabs.com/videos.json) to a local file, then run the following command with a new output directory. Counts can change as the archive updates.

```sh
node scripts/check-launches.mjs videos.local.json reports/bench
```

The script verifies 20 unique source URLs, the embedded report payloads, and cross-launch aggregation with simulated creators. It writes the input snapshots and reports locally. DOM inspection was an additional release check outside this script.

The X v2 adapter was tested with mock responses. Separately, a local Treg Smart Router snapshot containing 18 actual direct quotes passed replay, sorting, bookmarking, notes, zoom and export checks. That data and the individual profile images are excluded from this repository.
