# LaunchReplay local JSON import

Save one JSON object with a `launch` post and a `quotes` array of 0–5,000 posts. The [JSON Schema](input.schema.json) accepts only the fields listed here.

## Minimal example with one quote

```json
{
  "launch": { "id": "1", "handle": "maker", "name": "Sam", "body": "We launched!" },
  "quotes": [
    {
      "id": "2", "handle": "reader_1", "name": "Jo", "body": "Try this.",
      "delay": 90, "likes": 2, "views": 30, "followers": 100
    }
  ]
}
```

Both post types require a post `id` (a string of 1–22 decimal digits), an author `handle` (1–15 ASCII letters, digits or underscores, without `@`), a display `name` and the post `body` as strings. Keep IDs in quotes to preserve precision.

- The launch may include `title` and `createdAt` (prefer UTC ISO 8601) as strings. Optional `views`, `likes`, `quoteCount` and `repostCount` are nonnegative integers for the original post. Reposts fill unused spots up to 25 as blue arrows. Totals alone provide no account names or times.
- Set top-level `demo` to true for fictional data to disable X links.
- Each quote requires nonnegative safe integers for `delay`, `likes`, `views` and the author's `followers`. Measure `delay` in seconds from launch. Supply direct quotes only. The CLI discards mismatched parent IDs, duplicate post IDs and posts by the launch account.
- A quote may include the author's `verified` status (`true` or `false`) and `quotedId`, the ID of its direct parent. Use the same digit string format as `id`.
