import assert from "node:assert/strict";
import { test } from "node:test";
import { analyze, busiestWindow, dropCopies, longestRun, type AnalyzeOptions } from "../src/analyze.ts";
import type { RawCommit } from "../src/git.ts";

let serial = 0;
function commit(over: Partial<RawCommit> = {}): RawCommit {
  serial++;
  return {
    repo: "alpha",
    hash: `hash-${serial}`,
    email: "me@example.com",
    author: "Me",
    when: "2026-03-02T10:15:00+09:00",
    subject: `feat: change ${serial}`,
    changes: [],
    ...over,
  };
}

const OPTIONS: AnalyzeOptions = {
  year: 2026,
  name: "Me",
  authors: ["me@example.com"],
  today: { year: 2026, month: 12, day: 25 },
  generatedAt: "2026-12-25T04:00:00.000Z",
  repositoriesScanned: 2,
};

test("the longest run of true values is found", () => {
  assert.deepEqual(longestRun([false, true, true, false, true, true, true]), { start: 4, end: 6, length: 3 });
  assert.deepEqual(longestRun([true, true]), { start: 0, end: 1, length: 2 });
  assert.equal(longestRun([false, false]), null);
});

test("the busiest window may wrap past midnight", () => {
  const hours = new Array<number>(24).fill(1);
  hours[23] = 10;
  hours[0] = 10;
  assert.deepEqual(busiestWindow(hours, 3), { start: 22, total: 21 });
});

test("only the listed authors are counted, and the others are named", () => {
  const report = analyze(
    [commit(), commit(), commit({ email: "bot@example.com", author: "dependabot[bot]" })],
    new Map(),
    OPTIONS,
  );
  assert.equal(report.totals.commits, 2);
  assert.equal(report.totals.otherCommits, 1);
  assert.deepEqual(report.others, [["dependabot[bot]", 1]]);
});

test("an empty author list accepts everyone", () => {
  const report = analyze([commit(), commit({ email: "bot@example.com" })], new Map(), { ...OPTIONS, authors: [] });
  assert.equal(report.totals.commits, 2);
});

test("hours are the hours the author recorded, in the author's zone", () => {
  const report = analyze([commit({ when: "2026-03-02T23:30:00-08:00" })], new Map(), OPTIONS);
  assert.equal(report.byHour[23], 1);
  assert.equal(report.firstCommit?.date, "2026-03-02");
  assert.equal(report.firstCommit?.time, "23:30");
});

test("other years and days after today are left out", () => {
  const report = analyze(
    [
      commit({ when: "2025-12-31T23:59:00+09:00" }),
      commit({ when: "2026-01-01T00:00:00+09:00" }),
      commit({ when: "2026-12-26T09:00:00+09:00" }),
    ],
    new Map(),
    OPTIONS,
  );
  assert.equal(report.totals.commits, 1);
  assert.equal(report.meta.lastDay, 358);
  assert.equal(report.meta.weeks, 52);
  assert.equal(report.weekHour.length, 52);
});

test("a finished year covers every day", () => {
  const report = analyze([commit()], new Map(), { ...OPTIONS, today: { year: 2027, month: 1, day: 3 } });
  assert.equal(report.meta.lastDay, 364);
  assert.equal(report.meta.weeks, 53);
});

test("a year that has not started is refused", () => {
  assert.throws(() => analyze([], new Map(), { ...OPTIONS, today: { year: 2025, month: 6, day: 1 } }));
});

test("copies are counted once", () => {
  const original = commit({ hash: "same", subject: "feat: shared history" });
  const clone = { ...original, repo: "beta" };
  const rebased = commit({ when: "2026-04-01T09:00:00+09:00", subject: "fix: rebased" });
  const rebasedCopy = { ...rebased, hash: "after-rebase" };
  const sameTextElsewhere = { ...rebased, hash: "other-repo", repo: "beta" };
  const report = analyze([original, clone, rebased, rebasedCopy, sameTextElsewhere], new Map(), OPTIONS);
  assert.equal(report.totals.commits, 3);
  assert.equal(report.meta.duplicatesDropped, 2);
});

test("a rebased copy listed before its original does not let a clone slip through", () => {
  // Repository alpha lists the rebased copy first, then the original. Repository beta is a clone holding the original.
  const original = commit({ hash: "original", when: "2026-04-01T09:00:00+09:00", subject: "fix: once" });
  const rebased = { ...original, hash: "rebased" };
  const cloned = { ...original, repo: "beta" };
  const report = analyze([rebased, original, cloned], new Map(), OPTIONS);
  assert.equal(report.totals.commits, 1);
  assert.equal(report.meta.duplicatesDropped, 2);
});

test("two commits in the same minute keep the order they were written in", () => {
  // Git lists the newest commit first.
  const later = commit({ when: "2026-05-05T10:15:40+09:00", subject: "fix: second" });
  const earlier = commit({ when: "2026-05-05T10:15:05+09:00", subject: "feat: first" });
  const report = analyze([later, earlier], new Map(), OPTIONS);
  assert.equal(report.firstCommit?.subject, "feat: first");
  assert.equal(report.lastCommit?.subject, "fix: second");
});

test("the report records the day it was generated", () => {
  assert.equal(analyze([commit()], new Map(), OPTIONS).meta.generatedOn, "2026-12-25");
  const past = analyze([commit()], new Map(), { ...OPTIONS, today: { year: 2027, month: 1, day: 3 } });
  assert.equal(past.meta.generatedOn, "2027-01-03");
});

test("line counts leave out generated and binary files", () => {
  const report = analyze(
    [
      commit({
        changes: [
          { path: "lib/main.dart", ins: 10, del: 2, binary: false },
          { path: "pubspec.lock", ins: 500, del: 400, binary: false },
          { path: "assets/icon.png", ins: 0, del: 0, binary: true },
          { path: "README.md", ins: 4, del: 1, binary: false },
        ],
      }),
    ],
    new Map(),
    OPTIONS,
  );
  assert.equal(report.totals.ins, 14);
  assert.equal(report.totals.del, 3);
  assert.equal(report.totals.filesTouched, 4);
  assert.deepEqual(
    report.languages.map((language) => [language.name, language.ins]),
    [
      ["Dart", 10],
      ["Markdown", 4],
    ],
  );
  assert.equal(report.repos[0]?.topLanguage, "Dart");
});

test("streak, busiest day and rhythm come from the days and hours", () => {
  const days = ["2026-03-01", "2026-03-02", "2026-03-03", "2026-03-10"];
  const raw = days.map((day) => commit({ when: `${day}T22:10:00+09:00` }));
  raw.push(commit({ when: "2026-03-10T23:40:00+09:00" }), commit({ when: "2026-03-10T03:05:00+09:00" }));
  const report = analyze(raw, new Map(), OPTIONS);
  assert.deepEqual(report.streak, { days: 3, start: "2026-03-01", end: "2026-03-03" });
  assert.equal(report.busiestDay?.date, "2026-03-10");
  assert.equal(report.busiestDay?.commits, 3);
  assert.equal(report.rhythm.peakHour, 22);
  assert.equal(report.rhythm.smallHours, 1);
  assert.equal(report.totals.activeDays, 4);
  assert.equal(report.monthHour[2]?.[22], 4);
  // March 1, 2026 is a Sunday; the other days are weekdays.
  assert.equal(report.byWeekday[6], 1);
  assert.equal(report.rhythm.weekendShare, 1 / 6);
});

test("a repository knows when it was planted", () => {
  const births = new Map<string, string | null>([
    ["alpha", "2026-02-01T10:00:00+09:00"],
    ["beta", "2019-05-05T10:00:00+09:00"],
  ]);
  const report = analyze([commit(), commit({ repo: "beta" }), commit({ repo: "beta" })], births, OPTIONS);
  assert.equal(report.totals.repos, 2);
  assert.equal(report.totals.bornRepos, 1);
  const beta = report.repos[0];
  assert.equal(beta?.name, "beta");
  assert.equal(beta?.bornThisYear, false);
  assert.equal(beta?.born, "2019-05-05");
  // March 2 is day 60, which is week 8. The commit was made at 10 o'clock.
  assert.deepEqual(beta?.cells, [[8, 10, 2]]);
});

test("conventional types, scopes and emoji are tallied", () => {
  const report = analyze(
    [
      commit({ subject: "feat(ring): ✨ one" }),
      commit({ subject: "feat(ring): two" }),
      commit({ subject: "docs: three" }),
      commit({ subject: "free form" }),
    ],
    new Map(),
    OPTIONS,
  );
  assert.deepEqual(report.types, [
    ["feat", 2],
    ["docs", 1],
  ]);
  assert.deepEqual(report.scopes, [["ring", 2]]);
  assert.deepEqual(report.emojis, [["✨", 1]]);
  assert.equal(report.conventionalShare, 0.75);
});

test("a repository's own report counts what the forest counts for it", () => {
  // Alpha and beta share one commit by hash. It belongs to alpha, which is read first.
  const shared = commit({ hash: "shared", subject: "feat: shared" });
  const raw = [shared, commit(), { ...shared, repo: "beta" }, commit({ repo: "beta" })];
  const whole = analyze(raw, new Map(), OPTIONS);
  const unique = dropCopies(raw).kept;
  for (const repo of whole.repos) {
    const own = analyze(
      unique.filter((entry) => entry.repo === repo.name),
      new Map(),
      OPTIONS,
    );
    assert.equal(own.totals.commits, repo.commits, repo.name);
  }
  assert.deepEqual(
    whole.repos.map((repo) => [repo.name, repo.commits]),
    [
      ["alpha", 2],
      ["beta", 1],
    ],
  );
});

test("a tree planted this year starts its rings at the week it was planted", () => {
  // June 20 is day 170, which is week 24. The first counted commit comes on August 1, in week 30.
  const raw = [commit({ when: "2026-08-01T22:00:00+09:00" }), commit({ when: "2026-09-01T22:00:00+09:00" })];
  const planted = analyze(raw, new Map([["alpha", "2026-06-20T21:00:00+09:00"]]), OPTIONS);
  assert.equal(planted.repos[0]?.firstWeek, 24);
  // An older tree, or one with no recorded birth, has a ring for every week.
  assert.equal(analyze(raw, new Map([["alpha", "2024-06-20T21:00:00+09:00"]]), OPTIONS).repos[0]?.firstWeek, 0);
  assert.equal(analyze(raw, new Map(), OPTIONS).repos[0]?.firstWeek, 0);
  // A birth recorded after the first counted commit does not hide that commit.
  assert.equal(analyze(raw, new Map([["alpha", "2026-11-01T09:00:00+09:00"]]), OPTIONS).repos[0]?.firstWeek, 30);
});

test("the report draws from the week it is told to", () => {
  const raw = [commit()];
  assert.equal(analyze(raw, new Map(), OPTIONS).meta.firstWeek, 0);
  assert.equal(analyze(raw, new Map(), { ...OPTIONS, firstWeek: 24 }).meta.firstWeek, 24);
  // The request cannot pass the last week of the report.
  assert.equal(analyze(raw, new Map(), { ...OPTIONS, firstWeek: 99 }).meta.firstWeek, 51);
});

test("copies that the caller removed are still counted in the report", () => {
  const copy = commit({ when: "2026-04-01T09:00:00+09:00" });
  const outside = commit({ when: "2025-04-01T09:00:00+09:00" });
  const report = analyze([commit()], new Map(), { ...OPTIONS, droppedCopies: [copy, outside] });
  assert.equal(report.totals.commits, 1);
  assert.equal(report.meta.duplicatesDropped, 1);
});

test("a repository records the start of its busiest three hours", () => {
  const raw = [
    commit({ when: "2026-03-02T23:10:00+09:00" }),
    commit({ when: "2026-03-03T00:20:00+09:00" }),
    commit({ when: "2026-03-04T00:40:00+09:00" }),
    commit({ when: "2026-03-05T10:00:00+09:00" }),
  ];
  const report = analyze(raw, new Map(), OPTIONS);
  // Hours 22, 23 and 0 hold three commits, and no earlier window holds more.
  assert.equal(report.repos[0]?.windowStart, 22);
});

test("each month names its busiest repositories and the trees planted in it", () => {
  const births = new Map<string, string | null>([
    ["alpha", "2026-03-02T10:00:00+09:00"],
    ["beta", "2026-03-20T10:00:00+09:00"],
    ["gamma", "2024-01-01T10:00:00+09:00"],
  ]);
  const raw = [
    commit({ repo: "alpha", when: "2026-03-02T10:00:00+09:00" }),
    commit({ repo: "beta", when: "2026-03-20T10:00:00+09:00" }),
    commit({ repo: "beta", when: "2026-03-21T10:00:00+09:00" }),
    commit({ repo: "gamma", when: "2026-04-05T10:00:00+09:00" }),
  ];
  const report = analyze(raw, births, OPTIONS);
  const march = report.byMonth[2];
  assert.ok(march);
  assert.equal(march.commits, 3);
  assert.deepEqual(march.top, [
    ["beta", 2],
    ["alpha", 1],
  ]);
  assert.deepEqual(march.planted, ["alpha", "beta"]);
  // Gamma was planted in an earlier year, so April names no new tree.
  assert.deepEqual(report.byMonth[3]?.planted, []);
  assert.deepEqual(report.byMonth[3]?.top, [["gamma", 1]]);
  assert.deepEqual(report.byMonth[0], { commits: 0, ins: 0, del: 0, top: [], planted: [] });
});
