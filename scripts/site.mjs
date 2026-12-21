import { mkdirSync, writeFileSync } from "node:fs";
import { catalog } from "../site/catalog.mjs";
import { playground } from "../lib/report.mjs";
const dir = new URL("../dist/site/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("index.html", dir), playground(catalog));
console.log("Built LaunchReplay library with " + catalog.length + " launches.");
