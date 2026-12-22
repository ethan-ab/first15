import test from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../lib/normalize.mjs";

const launch = { id: "1", handle: "Launch", name: "Team", body: "Hello" };
const quote = {
  id: "2",
  handle: "user_1",
  name: "User",
  body: "",
  delay: 0,
  likes: 0,
  views: 1,
  followers: 2,
};
const report = (...quotes) => ({ launch, quotes });

test("projects clean copies and keeps optional fields and precise IDs", () => {
  const metadata = { title: "Launch day", createdAt: "2026-01-01T00:00:00Z" };
  const item = { ...quote, id: "9".repeat(22), quotedId: "1", verified: false };
  const input = {
    launch: { ...launch, ...metadata, handle: " @Launch ", extra: true },
    quotes: [{ ...item, body: " a\0\nb ", extra: true }],
  };
  const before = structuredClone(input);
  assert.deepEqual(normalize(input), {
    launch: { ...launch, ...metadata },
    quotes: [{ ...item, body: "a\nb" }],
  });
  assert.deepEqual(input, before);
});

test("first eligible ID wins before stable sorting", () => {
  const later = { ...quote, delay: 10 };
  const first = { ...quote, id: "4" };
  const second = { ...quote, id: "3" };
  assert.deepEqual(
    normalize(
      report(
        { ...quote, quotedId: "8" },
        { ...quote, handle: "@LAUNCH" },
        { ...quote, id: launch.id },
        later,
        first,
        quote,
        second,
      ),
    ),
    report(first, second, later),
  );
});

test("allows empty reports and caps input before deduplication", () => {
  assert.deepEqual(normalize(report()), report());
  assert.deepEqual(normalize(report(...Array(5000).fill(quote))), report(quote));
  assert.throws(() => normalize(report(...Array(5001).fill(quote))), /5000/);
});

test("rejects malformed structure, identifiers and field types with paths", () => {
  assert.throws(() => normalize(null), /report/);
  assert.throws(() => normalize({ launch }), /quotes/);
  assert.throws(() => normalize(report(null)), /quotes\[0\]/);
  for (const id of [1, "", "1e2", "1\n", "9".repeat(23)]) {
    assert.throws(() => normalize({ launch: { ...launch, id }, quotes: [] }), /launch\.id/);
    assert.throws(() => normalize(report({ ...quote, id })), /quotes\[0\]\.id/);
    assert.throws(() => normalize(report({ ...quote, quotedId: id })), /quotedId/);
  }
  for (const handle of ["", "@@user", "../x", "a".repeat(16), 1]) {
    assert.throws(() => normalize(report({ ...quote, handle })), /handle/);
  }
  assert.throws(() => normalize(report({ ...quote, verified: "false" })), /verified/);
  assert.throws(() => normalize(report({ ...quote, body: {} })), /body/);
});

test("requires finite nonnegative integer metrics and delay", () => {
  for (const key of ["likes", "views", "followers", "delay"]) {
    for (const value of [-1, 0.1, Infinity, NaN, "0", null, undefined]) {
      assert.throws(() => normalize(report({ ...quote, [key]: value })), new RegExp(key));
    }
  }
});

test("the public catalog can preserve missing counts but always needs a timestamp", () => {
  const opts = { allowMissingMetrics: true };
  const input = report({ ...quote, views: null, likes: 0, followers: null });
  assert.deepEqual(normalize(input, opts), input);
  assert.throws(() => normalize(report({ ...quote, delay: null }), opts), /delay/);
  assert.throws(() => normalize(report({ ...quote, views: -1 }), opts), /views/);
});
