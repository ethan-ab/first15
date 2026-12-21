import { readFileSync } from "node:fs";

export const catalog = JSON.parse(readFileSync(new URL("./launches.json", import.meta.url), "utf8"));
