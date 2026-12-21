import { readFileSync } from "node:fs";

export const catalog = JSON.parse(readFileSync(new URL("./launches.json", import.meta.url), "utf8"));
const recent = JSON.parse(readFileSync(new URL("./recent.json", import.meta.url), "utf8"));
for (const row of recent) {
  const { id, handle, name, title, views, likes, quoteCount, ...meta } = row;
  const createdAt = new Date(Number(BigInt(id) >> 22n) + 1288834974657).toISOString();
  catalog.push({
    launch: {
      id,
      handle,
      name: name || title.split(" · ")[0],
      title,
      body: "",
      createdAt,
      views,
      likes,
      ...(quoteCount != null ? { quoteCount } : {}),
    },
    ...meta,
    snapshot: "2026-12-21",
    quotes: [],
  });
}
