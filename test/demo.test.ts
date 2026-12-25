import assert from "node:assert/strict";
import { test } from "node:test";
import { analyze } from "../src/analyze.ts";
import { dayOfYear, parseWallClock } from "../src/dates.ts";
import { DEMO_EMAIL, demoHistory } from "../src/demo.ts";
import { renderPage } from "../src/render/page.ts";
import { leansToNight } from "../src/render/ring.ts";
import { stringsFor } from "../src/render/strings.ts";

const OPTIONS = {
  year: 2026,
  name: "Demo",
  authors: [DEMO_EMAIL],
  today: { year: 2026, month: 12, day: 25 },
  generatedAt: "2026-12-25T04:00:00.000Z",
  repositoriesScanned: 9,
};

test("the demo is the same on every run", () => {
  const first = demoHistory(2026, 358);
  const second = demoHistory(2026, 358);
  assert.deepEqual(first.raw, second.raw);
  assert.deepEqual([...first.births], [...second.births]);
  // Another year gives another forest.
  assert.notDeepEqual(demoHistory(2027, 358).raw.slice(0, 20), first.raw.slice(0, 20));
});

test("every demo commit falls inside the year, up to the last day, with a real clock time", () => {
  const { raw } = demoHistory(2026, 120);
  assert.ok(raw.length > 200);
  for (const commit of raw) {
    const clock = parseWallClock(commit.when);
    assert.ok(clock, commit.when);
    assert.equal(clock.year, 2026);
    assert.ok(dayOfYear(clock.year, clock.month, clock.day) <= 120, commit.when);
    assert.ok(clock.hour < 24 && clock.minute < 60 && clock.second < 60, commit.when);
  }
  assert.equal(new Set(raw.map((commit) => commit.hash)).size, raw.length);
});

test("the demo fills every part of the page", () => {
  const { raw, births } = demoHistory(2026, 358);
  const report = analyze(raw, births, OPTIONS);
  assert.equal(report.totals.repos, 9);
  assert.equal(report.totals.bornRepos, 7);
  assert.equal(report.totals.commits, raw.length);
  assert.equal(report.meta.duplicatesDropped, 0);
  assert.ok(report.repos.some(leansToNight));
  assert.ok(report.repos.some((repo) => !leansToNight(repo)));
  assert.ok(report.types.length >= 5);
  assert.ok(report.languages.length >= 5);
  const html = renderPage(report, stringsFor("en"), { letter: null });
  assert.equal(html.split('<figure class="tree"').length - 1, 9);
  assert.ok(!html.includes("undefined") && !html.includes("NaN"));
});

test("a demo early in the year holds only the trees planted by then", () => {
  const { raw, births } = demoHistory(2026, 30);
  assert.deepEqual([...births.keys()], ["almanac", "field-notes"]);
  assert.deepEqual([...new Set(raw.map((commit) => commit.repo))].sort(), ["almanac", "field-notes"]);
});
