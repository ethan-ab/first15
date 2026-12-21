import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({ Math });
vm.runInContext(readFileSync(new URL("../lib/layout.js", import.meta.url), "utf8"), context);
const { layoutNodes } = context;
const quote = (delay) => Object.freeze({ delay, views: 10, handle: "creator" });

test("preserves input order and isolated timing ellipses", () => {
  const rows = Object.freeze([3600, 900, 1800].map(quote));
  const result = layoutNodes(rows, 3600, 964, 610);
  assert.deepEqual(result, layoutNodes(rows, 3600, 964, 610));
  result.forEach(({ x, y }, i) => {
    const r = Math.hypot(x / (964 * 0.424), y / (610 * 0.422));
    assert.ok(Math.abs(r - (rows[i].delay / 3600) ** 0.44) < 1e-8);
  });
  assert.equal(layoutNodes([], 0, 320, 320).length, 0);
  assert.equal(layoutNodes([quote(0)], 0, 964, 610)[0].hideLabel, false);
});

for (const [w, h] of [
  [320, 320],
  [375, 480],
  [964, 610],
]) {
  for (const delay of [0, 3600, "mixed"]) {
    test(w + "px, 100 quotes at " + delay, () => {
      const rows = Array.from({ length: 100 }, (_, i) =>
        delay === "mixed" ? { ...quote(i ** 2 / 3), views: i } : quote(delay),
      );
      const nodes = layoutNodes(rows, 3600, w, h);
      assert.equal(nodes.length, rows.length);
      nodes.forEach(({ x, y, size, hideLabel }, i) => {
        assert.equal(typeof hideLabel, "boolean");
        assert.ok(size > 0 && Math.abs(x) + size / 2 + 4 <= w / 2 && Math.abs(y) + size / 2 + 4 <= h / 2);
        assert.ok(Math.hypot(x, y) >= (w < 500 ? 26 : 39) + size / 2 + 10);
        for (const p of nodes.slice(0, i)) {
          assert.ok(Math.hypot(x - p.x, y - p.y) >= (size + p.size) / 2 + 7.999);
        }
        if (!hideLabel) {
          const top = y + size / 2 + 7;
          assert.ok(Math.abs(x) + 42 <= w / 2 && top + 20 <= h / 2);
          for (const p of nodes) {
            assert.ok(
              Math.hypot(Math.max(0, Math.abs(x - p.x) - 42), Math.max(0, Math.abs(top + 10 - p.y) - 10)) >=
                p.size / 2 + 4,
            );
            if (!p.hideLabel && p !== nodes[i]) {
              assert.ok(Math.abs(x - p.x) >= 84 || Math.abs(top - p.y - p.size / 2 - 7) >= 20);
            }
          }
        }
      });
    });
  }
}
