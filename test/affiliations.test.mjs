import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { catalog } from "../site/catalog.mjs";
import { organizations } from "../site/organizations.mjs";
import { roleSources } from "../site/roles.mjs";
import { connection, enrichReplay, organizationFor, verifyLinks } from "../site/verify.mjs";

test("reviewed directories have unambiguous accounts, sources and announcement authors", () => {
  const handles = new Set(), launches = new Set(), people = new Set();
  for (const org of organizations) {
    assert.ok(org.accounts.includes(org.handle));
    assert.equal(new URL(org.url).protocol, "https:");
    for (const account of org.accounts) {
      assert.match(account, /^\w{1,15}$/);
      assert.ok(!handles.has(account.toLowerCase()), account);
      handles.add(account.toLowerCase());
    }
    for (const { id, author } of org.launches || []) {
      assert.ok(!launches.has(id), id);
      launches.add(id);
      const { launch } = catalog.find((s) => s.launch.id === id);
      assert.equal(launch.handle.toLowerCase(), author.toLowerCase());
      assert.equal(organizationFor(launch), org.handle);
      assert.equal(organizationFor({ ...launch, handle: "unrelated" }), "unrelated");
    }
  }
  for (const { company, url, people: records } of roleSources) {
    assert.equal(new URL(url).protocol, "https:");
    for (const [screen_name, name, label] of records) {
      const key = (company + "/" + screen_name).toLowerCase();
      assert.ok(!people.has(key), key);
      people.add(key);
      const post = { author: { screen_name, name } };
      assert.equal(connection(post, company).label, label);
      assert.equal(connection(post, "unrelated").label, "Unknown");
      post.author.name = "Unrelated person";
      assert.equal(connection(post, company).label, "Unknown");
    }
  }
});

test("founder launches need a direct matching mention, one employer and no conflicting evidence", () => {
  const launch = { handle: "alex", body: "Today we launched @Acme. Thanks @studio!" };
  assert.equal(organizationFor(launch, "Co-founder & CEO of @acme"), "Acme");
  for (const bio of [
    "Founder of @AcmeLabs", "Co-founder @acme | CEO @studio", "Former CEO @Acme",
    "Investor in @Acme", "I like @acme", "CEO @acme | Not affiliated with @acme",
  ]) assert.equal(organizationFor(launch, bio), "alex", bio);
  assert.equal(organizationFor({ ...launch, body: "contact hello@acme.com" }, "CEO @Acme"), "alex");
});

test("fresh links and archived evidence work for companies outside the directory", async () => {
  const root = {
    id: "2134967586010054736", text: "Meet @studio", author: { screen_name: "alex", description: "CEO @studio" },
  };
  const quote = {
    id: "2134971258278121910", quote: { id: root.id }, text: "Here we go",
    author: { screen_name: "bob", description: "Engineer at @studio" },
  };
  const report = await verifyLinks(root.id, [quote.id], async (id) => id === root.id ? root : quote);
  assert.equal(report.company, "studio");
  assert.equal(report.quotes[0].connection.label, "Self-reported team");
  const archive = {
    launch: { handle: "studio" },
    quotes: [{ id: "1", handle: "bob" }, { id: "2", handle: "eve", body: "Love @studio" }],
    profiles: { bob: "Former engineer @studio" },
    checks: { 2: { bioChecked: true } },
  };
  enrichReplay(archive);
  assert.equal(archive.quotes[0].connection.label, "Former team");
  assert.equal(archive.quotes[1].connection, undefined);
});

test("catalog enrichment keeps parent checks separate and matches distinct kinds of relationships", () => {
  for (const [author, handle, expected] of [
    ["satyanadella", "MSFTCopilot", "Official account"],
    ["shivanipod", "wajo_ai", "Official account"],
    ["canva", "MelanieCanva", "Co-founder & CEO"],
    ["datologyai", "jaschasd", "Angel investor"],
    ["datologyai", "leavittron", "Co-founder"],
    ["SpaceX", "elonmusk", "CEO"],
    ["anabology", "elonmusk", undefined],
  ]) {
    const item = structuredClone(catalog.find((s) => s.launch.handle.toLowerCase() === author.toLowerCase() &&
      s.quotes.some((q) => q.handle === handle)));
    const checks = structuredClone(item.checks);
    enrichReplay(item);
    const quote = item.quotes.find((q) => q.handle === handle);
    assert.equal(quote.connection?.label, expected);
    assert.deepEqual(item.checks, checks);
  }
});

test("creator coverage counts unique people, distinguishes outside roles and omits denials", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const summarize = vm.runInNewContext(app + "\naffiliationSummary");
  const rows = [
    ["AcmeHQ", "Official account"], ["Founder", "CEO"], ["founder", "Team"],
    ["one", "Unknown"], ["two", "Denies affiliation"], ["three", "Former team"],
    ["four", "Angel investor"], ["five", "Creative partner"],
  ].map(([handle, label]) => ({ handle, label }));
  assert.equal(summarize(rows, (q) => q.label),
    "1 official account · 1 team member · 1 former team member · 1 angel investor · 1 creative partner");
});
