import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Test what a user installs, away from the checkout and its generated files.
const cwd = mkdtempSync(join(tmpdir(), "launchreplay-package-"));
const run = (file, args) => execFileSync(process.execPath, [file, ...args], { cwd, encoding: "utf8" });
try {
  const npm = process.env.npm_execpath;
  const archive = run(npm, ["pack", process.cwd(), "--offline", "--silent"]).trim();
  run(npm, ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "./" + archive]);
  for (const command of ["launchreplay", "first15"]) {
    const output = command + ".html";
    run(npm, ["exec", "--offline", "--no", "--", command, "demo", "--out", output]);
    assert.match(readFileSync(join(cwd, output), "utf8"), /LaunchReplay/);
    console.log(command + " generated an offline report from the installed package.");
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
