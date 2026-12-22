# Launch library

[Browse the library](https://ethan-ab.github.io/launchreplay/) · [CLI guide](cli.md)

Explore 2,593 X launch posts published September 21 through December 21, 2026. **All dates** includes 20 earlier launches. Search by company or handle and compare engagement per 10,000 views. Quote sorting includes only launches with published quote counts. Individual quote replays require direct post links.

## Replay timing

The clock and slider show elapsed time since the original X post. Playback speeds through gaps between sampled quotes. Use the arrows beside the quote count to step to the previous or next sampled time, or drag the slider to inspect any point. Quotes in the same second appear together. The replay ends at the last sampled quote. A gap means the sample contains no quotes for that interval. Other activity may be missing.

The [December collection](https://ethan-ab.github.io/launchreplay/#december) includes 496 launches. The [Funding filter](https://ethan-ab.github.io/launchreplay/#funding) highlights 73 original announcements from companies and founders. Dates refer to publication on X. Amounts and stages reflect what the authors reported. Discovery sources include [Doomers](https://doomers.ai/launches/2026-12), [Launch Archive](https://launcharchive.ai/startup-launches/2026/december) and public X searches.

## Quotes and reposts

A replay shows the **first 25 quotes** we found, one per creator, in the order they were posted. There is no time limit: some launches reach 25 creators within two minutes, others take days. The breakdown shows how long after launch the first and last of them appeared. For reviewed videos, each quote also needs a verified direct reference to the launch. When there are fewer than 25, sampled repost accounts fill the free spots in blue. X’s overall count cannot tell us when quotes appeared, so some may be missing between those shown.

The [missing early data filter](https://ethan-ab.github.io/launchreplay/#gaps) lists reviewed videos with no verified quote in the first 25 minutes. If there is a replay, it starts later. In the audit CSV, **searched** means the launch search reached an empty page or the launch time. **Earlier** means a follow-up search targeted the interval before the earliest sampled second. **Partial** means the search may have more pages. All three can miss private, deleted or unindexed posts.

The video review compared original post IDs, publication times, authors and video attachments with public records from GetXAPI and FxTwitter. The breakdown says when an original post is no longer available. Across the library we checked the quoted post ID, author and publication time of each stored quote and new candidate. A reply counts when it also quotes the launch. We excluded other replies, self-quotes, reposts and records we could not verify. A build check rejects missing video reviews and unverified quotes, including those outside the first 25 minutes.

Open the quote count on a breakdown to see the individual X links in chronological order. This list includes repeat authors and early posts beyond the 25 places on the map. For example, [Launchpoint](https://ethan-ab.github.io/launchreplay/#quotes/2133230697686978860) has 38 verified early posts from 37 creators. The map shows the first 25 distinct creators found. X’s overall count also includes later activity.

The map gives green quotes priority. Public repost accounts fill the remaining spots in blue, up to 25 in total. [Launchdaykit](https://ethan-ab.github.io/launchreplay/#replay/2115807019085287590) shows 11 quotes and 14 of 30 reported reposts. Adding verified quotes reduces the number of reposts shown.

Use [Repost accounts](https://ethan-ab.github.io/launchreplay/#reposts) to find launches with public profiles from X’s repost lists, collected on December 21 and 22, 2026. Each list skips the launch author, sampled quote authors and duplicate handles. Reported totals without profiles stay in the breakdown.

Repost times are unknown, so the replay reveals blue profiles evenly in list order. Only quotes contribute to the timeline, creator stats and replay CSV.

## Find up to 25 early creators

1. Open a launch and select **Find who quoted this**, or choose **Analyze a launch**, paste a public X post link and select **Continue**.
2. Under **Search X**, start with **First 2m** for busy launches. Expand to **First hour** or **First day** until you have 25 creators. Copy direct post links into **Paste quote links**. You can also use **Copy prompt & open Grok** and bring the answer from [Grok](https://grok.com/) back to LaunchReplay. Free Grok usage has limits.
3. Select **Replay**. LaunchReplay sends only public status IDs to [FxTwitter](https://github.com/FxEmbed/FxEmbed/wiki/Status-Fetch-API) for lookup. It checks up to 25 links at a time, oldest first. It includes replies that quote the launch. It excludes other replies, reposts, self-quotes and posts whose quoted ID does not match the launch. The verifier uses the returned account, text and metrics. It ignores descriptions generated by Grok.
4. Choose **Creators → Earliest** to see the first sampled post per account. Larger replays offer **First 25 creators**. The map time also applies to Creators, Saved and the CSV. Select the time chip to restore the full timeline.

Use **Find more quotes** on a launch to extend its existing replay. LaunchReplay skips duplicates and checks up to 25 new links at a time. Select **Check more** on the replay to continue with the remaining links. Drafts and additional quotes stay in memory until you refresh or close the tab. Bookmarks and notes stay in browser storage.

If X returns only recent posts, use **Find earlier quotes** and the **Before** link to search from launch through the first sampled second. The boundary second overlaps so two simultaneous posts can both be found. Verify the older links, then repeat as needed.

## How affiliations work

The checker starts from the launch author. It recognizes [official company accounts and reviewed announcements](../site/organizations.mjs). On a personal account, it can also match a company mentioned in the original post to a single explicit founder or CEO role in the author’s bio. A company name in a title is insufficient.

The same rules run on the archive and on newly verified links. A role needs a [reviewed source](../site/roles.mjs) matching the organization, handle and display name, or an explicit statement in the available English profile or quote. The archive retains excerpts and selected evidence, so many full bios are unavailable. Self-reported roles can change. Select the source beside a label to inspect the evidence.

Official accounts, staff, former staff and outside relationships are counted separately. A denial stays visible on the post but does not count as an affiliation. No label means there is insufficient evidence. Neither a quote nor a role establishes paid promotion.

## Explore collected quotes

Open [Quote replay](https://ethan-ab.github.io/launchreplay/#replays) for sampled launches or [Affiliations](https://ethan-ab.github.io/launchreplay/#disclosures) for launches with a public relationship statement. Select a creator to see the evidence for any role and links to X.

The December 21, 2026 collection used up to two pages from [AnyAPI's X quote endpoint](https://getanyapi.com/api/twitter/quotes) per sampled launch, prioritizing high-view posts. We sorted by publication time, excluded the launch account and selected the earliest returned post per creator for up to 25 accounts. Earlier posts can fall outside those pages. The [Treg replay](https://ethan-ab.github.io/launchreplay/#replay/2134967586010054736) applies the same limit after merging its 18 archived quotes with the new sample.

On December 22, 2026 we read the available quote list of 1,970 launches through AnyAPI and checked every post that would enter a launch’s first 25 with FxTwitter. We also collected repost accounts for launches with fewer than 25 quotes. Of 2,613 launches, 2,005 now show 25 people, including 1,087 with quotes alone. X reports fewer than 25 quotes and reposts for 487 others. For the remaining 121, the lists returned fewer accounts than X counts. For 293 of the busiest launches the full list was not read, so their 25 quotes may not be the very first.

We searched public X posts for launches whose samples started at least a day late, then revisited busy launches with shorter gaps and some without a sample. We searched the first 25 minutes, narrowing the window for busy launches and widening it to the first day for some empty searches. We checked each new post and its quoted launch ID with FxTwitter before combining the results with the original sample. The [Claude widgets replay](https://ethan-ab.github.io/launchreplay/#replay/2132534213522149429) includes 25 creators from the first two minutes. The [DeepMind replay](https://ethan-ab.github.io/launchreplay/#replay/2130347348953845824) includes 25 in the first nine minutes.

The replay tracks **quote posts**. Replies are a separate metric. The striped interval marks the time before the earliest sampled quote. A gap can mean missing data. Neither search nor a limited page of results establishes the first 25 creators on X. Reported totals can change and include posts outside the sample.

The library uses GetXAPI and FxTwitter to check post IDs, quoted launch IDs, authors and dates. It excludes unconfirmed references, replies without a quote, self-quotes and reposts. Handles can change. Post IDs identify the original launch.

Open **Creators → Affiliations** in a replay to isolate public statements when available. Profiles come from [AnyAPI](https://getanyapi.com/api/twitter/profile) and FxTwitter. A missing portrait displays initials. Role descriptions reflect public statements at collection time and cannot establish employment on the launch date, payment or independence.

The separate local JSON import keeps files on your device. The [offline demo](https://github.com/ethan-ab/launchreplay/releases/download/v0.3.0/LaunchReplay.html) uses fictional test data.

## Data sources and coverage

[Download the full launch audit](https://ethan-ab.github.io/launchreplay/launch-audit.csv). Each row links to the original X post and the first and last sampled quotes, if available. It lists the media type, timestamp source, account image, sample size, verified quote count and longest gap between sampled quotes. The audit covers the published library. Quotes added in your browser stay in that tab.

The launch time is the publication time of the linked X announcement. A product can ship on a different date. Each build derives UTC times from X post IDs and checks them against the saved original-post timestamps where available. Delays use whole seconds elapsed between the two millisecond timestamps. Open a post to see UTC and local time. If the first sample starts more than 25 minutes after the announcement, **Find earlier quotes** lets you look for missing posts.

Launch images come from the original author’s X profile, including personal accounts for founder-led launches. When the original is unavailable, the library can use a saved profile image or an account lookup via Unavatar with generated fallbacks disabled. An account's image and handle can change.

The library is a dated sample of launch posts, including features and models. Multiple launches can belong to one company. The December 21 import matches posts by status ID, removes repeated titles from the new entries and derives UTC publication dates from X IDs. Views, likes, quotes, reposts, replies and bookmarks are read from X by post ID through FxTwitter, and each launch records when that happened. Posts that are no longer available keep their last known counts, are marked accordingly and stay out of the rankings. The main view compares each action with the other launches in the three-month window. Earlier entries use the full library. Counts keep growing after capture, and older posts have had more time to collect them. A video length filter only includes known durations.

Open [Videos](https://ethan-ab.github.io/launchreplay/#videos) for launches with a direct X MP4. Cards load only previews. Open a launch for playback and use **All dates** to include older videos. GIFs appear in the full library and loop silently unless you prefer reduced motion. Tap an animation to pause or resume it.

The catalog links to the original files on X. A clip can disappear after collection. If a clip is missing or fails to load, you can follow the source link or use the video lookup button when offered. That button sends the public post ID to FxTwitter. The player accepts only an attachment returned for that exact post.

For a new analysis, select the original post at the center of the replay map to see its attachment. LaunchReplay uses the photo or video returned during verification. Local JSON reports stay offline.

The library includes filtered and reformatted data from [Gridd's launch tracker](https://gridd.agency/launches) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with new rankings and rates calculated by LaunchReplay. Other sources include [Doomers AI](https://doomers.ai/launches), [animatiQ](https://animatiq.ai/launch-directory), [Kuchi](https://kuchi.kalarislabs.com/videos) and public posts via FxTwitter. Each launch links to its original X post. Remote images from X, Kuchi and Unavatar may become unavailable.
