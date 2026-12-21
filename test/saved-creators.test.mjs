import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { repostMix } from "../lib/reposts.mjs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

test("saving in a smaller snapshot preserves absent creators without counting or exporting them", async () => {
  const storage = new Map([
    ["first15:100:saved", '["absent"]'],
    ["first15:100:notes", '[["absent","Earlier note"]]'],
  ]);
  const clicks = [];
  const elements = new Map();
  const savedTab = { dataset: { tab: "saved" }, setAttribute() {} };
  const element = (selector) => {
    if (!elements.has(selector)) elements.set(selector, {
      addEventListener() {}, setAttribute() {}, removeAttribute() {}, showModal() {},
      style: { setProperty() {} }, lastChild: {}, contains: () => false,
    });
    return elements.get(selector);
  };
  let download;
  const mountReport = vm.runInNewContext(app + "\nmountReport", {
    repostMix,
    localStorage: { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    document: {
      querySelector: element,
      querySelectorAll: (selector) => selector === "[data-tab]" ? [savedTab] : [],
      addEventListener(type, cb) { if (type === "click") clicks.push(cb); },
      createElement: () => ({ click() {} }),
    },
    window: { addEventListener() {} },
    AbortController, Blob, clearInterval, setTimeout() {},
    URL: { createObjectURL(blob) { download = blob; } },
    ResizeObserver: class { observe() {} },
    layoutNodes: () => [],
  });
  mountReport({
    launch: { id: "100", handle: "launch" },
    quotes: [{ id: "101", handle: "Present", name: "Present", body: "Hi", delay: 1 }],
  });
  const click = (selector, dataset) => {
    for (const listener of clicks)
      listener({ target: { closest: (query) => query === selector ? { dataset } : null } });
  };
  assert.equal(element("#count").hidden, true);
  click("[data-save]", { save: "0" });
  click("[data-open],article", { open: "0" });
  element("#notes").oninput({ target: { value: "New note" } });
  assert.equal(element("#count").textContent, 1);
  assert.deepEqual(JSON.parse(storage.get("first15:100:saved")), ["absent", "present"]);
  assert.deepEqual(JSON.parse(storage.get("first15:100:notes")), [
    ["absent", "Earlier note"], ["present", "New note"],
  ]);
  savedTab.onclick();
  element("#export").onclick();
  const csv = await download.text();
  assert.match(csv, /Present,.*New note/);
  assert.doesNotMatch(csv, /absent|Earlier note/);
});
