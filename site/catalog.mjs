import { readFileSync } from "node:fs";

const sample = JSON.parse(readFileSync(new URL("../examples/demo.json", import.meta.url), "utf8"));

// Fictional launches with contrasting timing patterns. Reuse the same cast so
// people can recognize a creator across examples without using anyone's X data.
const releases = [
  [
    "Turnstile Maps",
    "turnstilemaps",
    "Pocket transit maps that work underground.",
    [
      [0, 59, 321, "The route line stays on screen when the train goes into the tunnel. Finally."],
      [
        4,
        142,
        4020,
        "I switched my phone to airplane mode halfway through this demo. All six transfers still worked.",
      ],
      [12, 180, 411, "Download the city before you leave home. Mine took 8 MB."],
      [6, 240, 136, "Does the offline view include elevator outages or just scheduled closures?"],
      [11, 333, 507, "I love the way the map rotates exactly once when you leave the station."],
      [3, 349, 1277, "You can share a route with someone who has no app installed. That’s the bit I needed."],
      [1, 484, 205, "The printable version includes the correct exit number."],
      [14, 590, 616, "Tried the large text setting on a small phone. Still readable."],
      [15, 622, 841, "The last train home deserves its own button. It has one here."],
      [16, 1040, 165, "Would love a watch version for the last two stops."],
    ],
  ],
  [
    "Quietframe Studio",
    "quietframehq",
    "Edit a screen recording by deleting a sentence.",
    [
      [9, 122, 870, "The cursor follows the cut. Watch the second half of the clip."],
      [11, 620, 253, "We cut out three long waits in our product walkthrough in under a minute."],
      [10, 695, 347, "You can keep the music playing under a deleted section of narration."],
      [
        2,
        1044,
        405,
        "Our release videos no longer need a second take every time I get a version number wrong.",
      ],
      [17, 2243, 1204, "A transcript that edits both your captions and your footage makes so much sense."],
      [14, 3468, 452, "Keyboard shortcuts are the first thing I check. This one has J, K and L."],
      [
        0,
        4457,
        9310,
        "I put the same recording through my regular editor and this one. The difference was 14 minutes.",
      ],
      [4, 4680, 3301, "The export preserves the original resolution, even on the free tier."],
      [8, 4905, 918, "This is what I use for the weekly build log now."],
    ],
  ],
  [
    "Patchpond 2.0",
    "patchpond",
    "Preview a pull request with a disposable copy of your database.",
    [
      [10, 9, 147, "First run took 18 seconds on the starter repo."],
      [
        8,
        19,
        271,
        "Worth watching how they mask personal data before the database copy leaves your network.",
      ],
      [13, 34, 1445, "The preview drops itself when you merge. Our staging bill needed this."],
      [5, 71, 362, "I can run two competing migrations against the same starting data."],
      [9, 124, 489, "The best part of this demo is the rollback at the end."],
      [
        4,
        216,
        5418,
        "I opened eight branches and got eight independent databases. Here’s what happened when I changed the schema.",
      ],
      [6, 287, 145, "How does the preview handle a branch that gets reopened?"],
      [3, 347, 950, "Finally a place to try that index before asking everyone else to pull it."],
      [2, 442, 630, "QA can try the fix without waiting for the next staging deploy."],
      [1, 604, 723, "Check the default TTL if you keep pull requests open across a weekend."],
      [16, 675, 404, "We replaced the staging calendar with one link per branch."],
      [7, 719, 1012, "My integration tests now reproduce the data shape that caused the bug."],
    ],
  ],
  [
    "Papertrail Radio",
    "papertrailfm",
    "Turn your reading list into a private audio feed.",
    [
      [17, 164, 543, "I sent it three essays before the commute. They were waiting in my podcast player."],
      [0, 911, 102, "The voice skips the footnotes but you can open them in the transcript."],
      [
        14,
        1404,
        834,
        "A separate feed for long reads is the first thing that’s made a dent in my bookmarks.",
      ],
      [
        13,
        3250,
        229,
        "I use the plain text import for my own drafts. Reading them aloud catches awkward sentences.",
      ],
      [2, 5678, 352, "Each chapter links back to a paragraph in the original article."],
      [
        5,
        7089,
        561,
        "It paused before a table and offered me a link to the page. A small detail I appreciate.",
      ],
      [3, 8723, 903, "Batching these for my next flight."],
    ],
  ],
];
export const catalog = [
  sample,
  ...releases.map(([title, handle, body, items], i) => {
    const base = 91000 + i * 100;
    const launch = {
      id: String(base),
      name: title,
      title,
      body,
      handle,
      createdAt: new Date(Date.UTC(2026, 9, 25 - i, 12)).toISOString(),
    };
    const quotes = items.map(([actor, delay, views, body], j) => ({
      ...sample.quotes[actor],
      id: String(base + j + 1),
      quotedId: launch.id,
      delay,
      body,
      views,
      likes: Math.round(views / (16 + j)),
    }));
    return { demo: true, launch, quotes };
  }),
];
