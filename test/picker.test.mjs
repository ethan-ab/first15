import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../lib/picker.js", import.meta.url), "utf8");

function picker(top = 100) {
  const rows = [], changes = [];
  function element() {
    const classes = new Set();
    return {
      classList: {
        add: (key) => classes.add(key),
        remove: (key) => classes.delete(key),
        toggle: (key, on) => on ? classes.add(key) : classes.delete(key),
        contains: (key) => classes.has(key),
      },
      setAttribute(key, value) { this[key] = String(value); },
      removeAttribute(key) { delete this[key]; },
      getBoundingClientRect: () => ({ top, bottom: top + 42, left: 30 }),
    };
  }
  const button = { ...element(), focus() {} }, label = {};
  const list = { ...element(), hidden: true, style: {}, append: (row) => rows.push(row), scrollHeight: 156 };
  const select = {
    id: "sort", selectedIndex: 0,
    options: ["Featured", "Newest first", "Most views", "Most quotes"].map((textContent) => ({ textContent })),
    get selectedOptions() { return [this.options[this.selectedIndex]]; },
    getAttribute: () => "Sort launches",
    parentElement: {
      insertAdjacentHTML() {},
      querySelector: (key) => ({ ".pickerButton": button, ".pickerList": list, ".pickerValue": label })[key],
      querySelectorAll: () => rows,
    },
    dispatchEvent(event) { changes.push([event.type, this.selectedIndex]); },
  };
  const scope = {
    document: Object.assign(new EventTarget(), { createElement: element }),
    window: Object.assign(new EventTarget(), { innerHeight: 640 }),
    Event,
  };
  vm.runInNewContext(source, scope);
  scope.installPicker(select, new AbortController().signal);
  const press = (key) => button.onkeydown({ key, timeStamp: 100, preventDefault() {} });
  return { button, label, list, rows, changes, press, select, reset: () => scope.syncPicker(select) };
}

test("arrow navigation previews a choice and Escape or Tab dismisses without sorting", () => {
  const { button, label, list, press, changes } = picker();
  for (const dismiss of ["Escape", "Tab"]) {
    press("Enter");
    press("ArrowDown");
    assert.equal(button["aria-activedescendant"], "sort-options-1");
    press(dismiss);
    assert.equal(list.hidden, true);
    assert.equal(button["aria-expanded"], "false");
    assert.equal(button["aria-activedescendant"], undefined);
    assert.equal(label.textContent, "Featured");
  }
  assert.deepEqual(changes, []);
});

test("typeahead, pointer selection and resets keep one checkmark and emit only actual changes", () => {
  const { button, label, list, rows, changes, press, select, reset } = picker(540);
  press("m");
  assert.ok(list.classList.contains("above"));
  press("Enter");
  assert.equal(label.textContent, "Most views");
  button.onclick();
  rows[2].onclick();
  button.onclick();
  rows[3].onclick();
  assert.equal(label.textContent, "Most quotes");
  assert.deepEqual(changes, [["change", 2], ["change", 3]]);
  select.selectedIndex = 0;
  reset();
  assert.equal(label.textContent, "Featured");
  assert.deepEqual(rows.filter((row) => row["aria-selected"] === "true"), [rows[0]]);
});
