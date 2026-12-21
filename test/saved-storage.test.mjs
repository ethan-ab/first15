import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const app = ["lib/post-time.mjs", "lib/reposts.mjs", "app.js"]
  .map((file) => source(file).replace(/^export /gm, "")).join("\n");
const launchId = "2130347348953845824"; // Posted 2026-12-08T17:02:42.587Z
const quotes = ["Alice", "Bob"].map((handle, i) => ({
  // Bob posts exactly 90 seconds after Alice, whose post shares the launch time.
  id: String(BigInt(launchId) + 1n + (BigInt(90000 * i) << 22n)), handle, name: handle, body: "Hi", delay: 90 * i,
}));

// Open one tab of the same launch. Tabs share the storage map, as in a browser.
function openTab(storage, createdAt = "2026-12-08T17:02:42.587Z") {
  const clicks = [], elements = new Map(), onWindow = {};
  let download;
  const savedTab = { dataset: { tab: "saved" }, setAttribute() {} };
  const element = (selector) => {
    if (!elements.has(selector)) elements.set(selector, {
      addEventListener() {}, setAttribute() {}, removeAttribute() {}, showModal() {},
      style: { setProperty() {} }, lastChild: {}, contains: () => false,
    });
    return elements.get(selector);
  };
  vm.runInNewContext(app + "\nmountReport", {
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem(k, v) { if (storage.full) throw Error("quota"); storage.set(k, v); },
    },
    window: { addEventListener(type, cb) { onWindow[type] = cb; } },
    document: {
      querySelector: element,
      querySelectorAll: (selector) => selector === "[data-tab]" ? [savedTab] : [],
      addEventListener(type, cb) { if (type === "click") clicks.push(cb); },
      createElement: () => ({ click() {} }),
    },
    AbortController, Blob, clearInterval, setTimeout() {},
    URL: { createObjectURL(blob) { download = blob; } },
    ResizeObserver: class { observe() {} },
    layoutNodes: () => [],
  })({ launch: { id: launchId, handle: "launch", createdAt }, quotes });
  const click = (selector, dataset) => clicks.forEach((cb) =>
    cb({ target: { closest: (query) => query === selector ? { dataset } : null } }));
  return {
    element, onWindow,
    save: (i) => click("[data-save]", { save: String(i) }),
    note(i, value) {
      click("[data-open],article", { open: String(i) });
      element("#notes").oninput({ target: { value } });
    },
    async csv() {
      savedTab.onclick();
      element("#export").onclick();
      return download.text();
    },
  };
}
const read = (storage, name) => JSON.parse(storage.get("first15:2130347348953845824:" + name) || "[]");

test("two tabs on one launch keep each other's saves and notes", () => {
  const storage = new Map();
  const a = openTab(storage), b = openTab(storage);
  a.save(0);
  b.save(1);
  assert.deepEqual(read(storage, "saved"), ["alice", "bob"]);
  a.note(0, "From A");
  b.note(1, "From B");
  assert.deepEqual(read(storage, "notes"), [["alice", "From A"], ["bob", "From B"]]);
  b.save(1);
  assert.deepEqual(read(storage, "saved"), ["alice"]);
  assert.equal(b.element("#count").textContent, 1);
});

test("another tab's change updates the saved count", () => {
  const storage = new Map();
  const a = openTab(storage), b = openTab(storage);
  a.save(0);
  b.onWindow.storage({ key: "first15:2130347348953845824:saved" });
  assert.equal(b.element("#count").textContent, 1);
});

test("damaged notes cannot erase saved creators", () => {
  const storage = new Map([["first15:2130347348953845824:notes", "{broken"], ["first15:2130347348953845824:saved", '["alice","carol"]']]);
  openTab(storage).save(1);
  assert.deepEqual(read(storage, "saved"), ["alice", "carol", "bob"]);
});

test("a full or blocked store keeps this tab's saves in memory", () => {
  const storage = new Map();
  const tab = openTab(storage);
  storage.full = true;
  tab.save(0);
  tab.save(1);
  assert.equal(tab.element("#count").textContent, 2);
});

test("saves record when they happened, and exports carry launch, post and save dates", async () => {
  const storage = new Map([["first15:2130347348953845824:saved", '["bob"]']]);
  const before = Date.now();
  const tab = openTab(storage);
  tab.save(0);
  const [[handle, at]] = read(storage, "savedAt");
  assert.equal(handle, "alice");
  assert.ok(Date.parse(at) >= before - 1000 && Date.parse(at) <= Date.now() + 1000);
  const [header, ...rows] = (await tab.csv()).split("\r\n").map((line) => line.split(","));
  const cell = (row, name) => row[header.indexOf(name)];
  const [alice, bob] = ["Alice", "Bob"].map((h) => rows.find((r) => r[0] === h));
  assert.equal(cell(alice, "Launched at (UTC)"), "2026-12-08T17:02:42.587Z");
  assert.equal(cell(bob, "Posted at (UTC)"), "2026-12-08T17:04:12.587Z");
  assert.equal(cell(alice, "Saved at (UTC)"), at);
  assert.equal(cell(bob, "Saved at (UTC)"), "", "older saves have no recorded date");
  tab.save(0);
  assert.deepEqual(read(storage, "savedAt"), []);
  // A local file whose dates disagree with its post IDs gets no invented post time.
  const mismatch = await openTab(new Map(storage), "2026-12-01T10:00:00.000Z").csv();
  assert.doesNotMatch(mismatch, /2026-12-08T|2026-12-01T10:01/);
});
