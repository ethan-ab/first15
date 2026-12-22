import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { catalog } from "../site/catalog.mjs";
import { repostMix, revealedReposts } from "../lib/reposts.mjs";

const replayClock = vm.runInNewContext(
  readFileSync(new URL("../app.js", import.meta.url), "utf8") + "\nreplayClock",
);

test("every launch reaches each recorded second at all playback speeds", () => {
  for (const item of catalog) {
    const { launch, quotes } = item;
    const { count } = repostMix(item);
    const plan = replayClock(quotes, count);
    const origin = BigInt(launch.id) >> 22n;
    const expected = [...new Set(quotes.map(q => Number(((BigInt(q.id) >> 22n) - origin) / 1000n)))];
    assert.equal(plan.end, expected.at(-1) ?? 0, launch.id);
    assert.ok(plan.frames <= 500, launch.id);
    for (const speed of [1, 2, 4]) {
      let frame = 0, index = 0, previous = -1, idle = 0, reposts = 0;
      while (true) {
        const second = plan.secondsAt(frame);
        assert.ok(second >= previous && second <= plan.end, launch.id);
        const visible = revealedReposts(count, frame, 0, plan.frames);
        assert.ok(visible >= reposts && visible <= count, launch.id);
        if (second === expected[index] || visible !== reposts) idle = 0;
        if (second === expected[index]) index++;
        if (index < expected.length) assert.ok(second < expected[index], launch.id);
        assert.ok(idle <= 25, launch.id);
        reposts = visible;
        previous = second;
        if (frame === plan.frames) break;
        const next = plan.advance(frame, speed);
        assert.ok(next > frame && next <= plan.frames, launch.id);
        frame = next;
        idle += speed;
      }
      assert.equal(index, expected.length, launch.id);
      assert.equal(previous, plan.end, launch.id);
      assert.equal(reposts, count, launch.id);
    }
  }
});

test("the Physical Intelligence gap can be crossed in a single step or 1.2 seconds", () => {
  const { quotes } = catalog.find(s => s.launch.id === "2133217799464165405");
  const plan = replayClock(quotes);
  const cursor = 37 * 3600 + 2 * 60 + 12;
  assert.equal(plan.adjacent(cursor, -1), 62037);
  assert.equal(plan.adjacent(cursor, 1), 164544);
  assert.equal(plan.frameAt(164544) - plan.frameAt(62037), 24);
  let frame = plan.frameAt(cursor);
  while (frame < plan.frames) frame = plan.advance(frame, 4);
  assert.equal(plan.secondsAt(frame), 164544);
});

test("stepping handles ties, single-quote launches and resumed playback", () => {
  const plan = replayClock([52, 52, 84, 84, 113].map(delay => ({ delay })));
  assert.equal(plan.adjacent(52, 1), 84);
  assert.equal(plan.adjacent(84, -1), 52);
  assert.equal(plan.adjacent(113, 1), 113);
  assert.equal(plan.adjacent(0, -1), 0);
  const resumed = plan.advance(plan.frameAt(83), 4);
  assert.equal(plan.secondsAt(resumed), 84);
  const single = replayClock([{ delay: 1260 }]);
  assert.equal(single.secondsAt(0), 0);
  assert.equal(single.secondsAt(single.frames), 1260);
  assert.equal(replayClock([{ delay: 0 }]).frames, 0);
});
