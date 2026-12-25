import assert from "node:assert/strict";
import { test } from "node:test";
import { analyze } from "../src/analyze.ts";
import type { RawCommit } from "../src/git.ts";
import { CLIENT } from "../src/render/client.ts";
import { fillLetter, renderPage } from "../src/render/page.ts";
import { leansToNight, plantingOrder, renderPoster } from "../src/render/ring.ts";
import { pageSlugs } from "../src/render/slug.ts";
import { stringsFor } from "../src/render/strings.ts";
import { cycleName, esc, heat, mix, quantiles, theme } from "../src/render/svg.ts";
import type { Report } from "../src/report.ts";

function fixture(today = { year: 2026, month: 12, day: 25 }): Report {
  const raw: RawCommit[] = [];
  let serial = 0;
  const add = (repo: string, when: string, subject: string) =>
    raw.push({
      repo,
      hash: `h${serial++}`,
      email: "me@example.com",
      author: "Me",
      when,
      subject,
      changes: [{ path: "src/main.ts", ins: 12, del: 4, binary: false }],
    });
  add("alpha", "2026-01-05T22:10:00+09:00", "feat: <script>alert(1)</script>");
  add("alpha", "2026-03-10T09:30:00+09:00", 'fix(ui): quote " and ampersand &');
  add("beta", "2026-03-11T10:00:00+09:00", "docs: write the guide");
  add("beta", "2026-06-20T23:55:00+09:00", "chore: tidy");
  return analyze(raw, new Map([["alpha", "2026-01-05T22:10:00+09:00"]]), {
    year: 2026,
    name: "Me & <Co>",
    authors: ["me@example.com"],
    today,
    generatedAt: "2026-12-25T04:00:00.000Z",
    repositoriesScanned: 2,
  });
}

function commitsOn(days: string[]): RawCommit[] {
  return days.map((day, index) => ({
    repo: "alpha",
    hash: `d${index}`,
    email: "me@example.com",
    author: "Me",
    when: `${day}T10:00:00+09:00`,
    subject: `feat: ${day}`,
    changes: [],
  }));
}

const BASE = { year: 2026, name: "Me", authors: ["me@example.com"], generatedAt: "", repositoriesScanned: 1 };

test("text from the repository is escaped before it reaches the page", () => {
  const html = renderPage(fixture(), stringsFor("ko"), { letter: null });
  assert.ok(html.includes("feat: &lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(!html.includes("<script>alert(1)"));
  assert.ok(html.includes("Me &amp; &lt;Co&gt;"));
  assert.ok(!html.includes("Me & <Co>"));
});

test("the page loads nothing from the network", () => {
  const html = renderPage(fixture(), stringsFor("ko"), { letter: null });
  assert.equal(/(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i.test(html), false);
  assert.equal(/url\(\s*["']?(?:https?:)?\/\//i.test(html), false);
  assert.equal(/@import/i.test(html), false);
  assert.equal(/<link\b/i.test(html), false);
});

test("the section has one ring for every week so far", () => {
  const report = fixture();
  const html = renderPage(report, stringsFor("ko"), { letter: null });
  assert.equal(html.split('class="ring"').length - 1, report.meta.weeks);
  assert.equal(html.split('class="core-cell"').length - 1, report.meta.weeks);
  assert.equal(html.split('<figure class="tree"').length - 1, 2);
});

test("the letter is printed only when one is given, and it is escaped", () => {
  const without = renderPage(fixture(), stringsFor("ko"), { letter: null });
  assert.ok(!without.includes('class="letter"'));
  const withLetter = renderPage(fixture(), stringsFor("ko"), { letter: "첫 문단 <b>\n둘째 줄\n\n둘째 문단\n\nClaude" });
  assert.ok(
    withLetter.includes(
      '<div class="letter"><p>첫 문단 &lt;b&gt;<br>둘째 줄</p><p>둘째 문단</p><p class="sig">Claude</p></div>',
    ),
  );
});

test("a letter quotes numbers from the report", () => {
  const report = fixture();
  const s = stringsFor("ko");
  assert.equal(fillLetter("커밋 {{commits}}개, 저장소 {{ repos }}곳", report, s), "커밋 4개, 저장소 2곳");
  // The fixture has one commit at 22:10 and one at 23:55.
  assert.equal(fillLetter("{{hours:21-24}} / {{hours:9-11}} / {{hours:0-24}}", report, s), "2 / 2 / 4");
  assert.equal(fillLetter("{{topType}} {{topTypeCount}} {{largestRepo}}", report, s), "chore 1 alpha");
  // Unknown names, impossible ranges and values the report does not hold stay as written.
  assert.equal(
    fillLetter("{{unknown}} {{hours:23-2}} {{sessions}}", report, s),
    "{{unknown}} {{hours:23-2}} {{sessions}}",
  );
  // A name that every object inherits is not a placeholder.
  assert.equal(fillLetter("{{constructor}} {{toString}}", report, s), "{{constructor}} {{toString}}");
  const html = renderPage(report, s, { letter: "올해 커밋은 {{commits}}개입니다.\n\nClaude" });
  assert.ok(html.includes("<p>올해 커밋은 4개입니다.</p>"));
});

test("the streak is called open only when it reaches the day of the run", () => {
  const s = stringsFor("ko");
  const days = ["2026-12-23", "2026-12-24", "2026-12-25"];
  const open = analyze(commitsOn(days), new Map(), { ...BASE, today: { year: 2026, month: 12, day: 25 } });
  assert.ok(renderPage(open, s, { letter: null }).includes(s.year.streakOpen));
  const closed = analyze(commitsOn(days), new Map(), { ...BASE, today: { year: 2026, month: 12, day: 27 } });
  assert.ok(!renderPage(closed, s, { letter: null }).includes(s.year.streakOpen));
  // A past year ends on December 31, which is not the day of the run.
  const yearEnd = ["2026-12-29", "2026-12-30", "2026-12-31"];
  const past = analyze(commitsOn(yearEnd), new Map(), { ...BASE, today: { year: 2027, month: 3, day: 1 } });
  const html = renderPage(past, s, { letter: null });
  assert.ok(!html.includes(s.year.streakOpen));
  assert.ok(html.includes(s.colophon.made("2027년 3월 1일")));
});

test("the section is visible without the script, and the script starts the growth", () => {
  const html = renderPage(fixture(), stringsFor("ko"), { letter: null });
  assert.ok(html.includes('<svg id="ring" class="ring-svg" viewBox'));
  assert.ok(html.includes('document.getElementById("ring").classList.add("grow")'));
});

test("the client script is valid JavaScript", () => {
  // The script is a string inside a template literal. A lost backslash there breaks every tooltip.
  assert.doesNotThrow(() => new Function(CLIENT));
  const html = renderPage(fixture(), stringsFor("ko"), { letter: null });
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1] as string);
  assert.equal(inline.length, 2);
  for (const script of inline) assert.doesNotThrow(() => new Function(script));
});

test("both languages render the whole page", () => {
  const report = fixture();
  const korean = renderPage(report, stringsFor("ko"), { letter: null });
  const english = renderPage(report, stringsFor("en"), { letter: null });
  assert.ok(korean.includes('<html lang="ko">') && korean.includes("2026년의 나이테"));
  assert.ok(english.includes('<html lang="en">') && english.includes("The rings of 2026"));
  assert.ok(!english.includes("undefined") && !korean.includes("undefined"));
});

test("the poster is a standalone SVG document", () => {
  const svg = renderPoster(fixture(), stringsFor("ko"));
  assert.ok(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.trimEnd().endsWith("</svg>"));
  assert.ok(!svg.includes("data-tip"));
});

test("numbers read naturally in each language", () => {
  const ko = stringsFor("ko");
  const en = stringsFor("en");
  assert.equal(ko.compact(4_385_373), "439만");
  assert.equal(ko.compact(438_255), "43.8만");
  assert.equal(ko.compact(21_092_000), "2,109만");
  assert.equal(ko.compact(120_000_000), "1.2억");
  assert.equal(ko.compact(9_999), "9,999");
  assert.equal(en.compact(4_385_373), "4.4M");
  assert.equal(ko.percent(0.997), "99.7%");
  assert.equal(ko.percent(1), "100%");
  assert.equal(ko.percent(0.004), "0.4%");
  assert.equal(ko.percent(0.2324), "23%");
  assert.equal(ko.hourRange(10, 3), "10시~13시");
  assert.equal(ko.hourRange(22, 3), "22시~1시");
  assert.equal(ko.hourRange(21, 3), "21시~24시");
  assert.equal(en.hourRange(21, 3), "21:00–24:00");
});

test("drawing helpers", () => {
  assert.equal(esc(`a<b>&"c"\nd`), "a&lt;b&gt;&amp;&quot;c&quot;&#10;d");
  assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(mix("#102030", "#405060", 0), "#102030");
  assert.equal(cycleName(2026), "丙午");
  assert.equal(cycleName(2024), "甲辰");
  const cuts = quantiles([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
  assert.deepEqual(cuts, [3, 5, 7, 9]);
  assert.notEqual(heat(0, cuts), heat(1, cuts));
  assert.notEqual(heat(1, cuts), heat(10, cuts));
  // Each of the five groups has its own step.
  assert.equal(new Set([1, 4, 6, 8, 10].map((value) => heat(value, cuts))).size, 5);
});

test("a heat map of mostly equal days keeps the common value light", () => {
  const values = [1, 1, 1, 1, 1, 1, 1, 1, 1, 50];
  const cuts = quantiles(values, 5);
  assert.deepEqual(cuts, [1]);
  assert.equal(heat(1, cuts), theme.wood[1]);
  assert.equal(heat(50, cuts), theme.wood[5]);
  assert.equal(heat(7, []), theme.wood[1]);
});

test("the busiest group of a heat map takes the darkest step", () => {
  // Seven days of one commit and three days of two.
  const few = quantiles([1, 1, 1, 1, 1, 1, 1, 2, 2, 2], 5);
  assert.deepEqual(few, [1]);
  assert.equal(heat(1, few), theme.wood[1]);
  assert.equal(heat(2, few), theme.wood[5]);
  // One quiet day and four equal busy days still get two colors.
  const split = quantiles([1, 3, 3, 3, 3], 5);
  assert.deepEqual(split, [1]);
  assert.notEqual(heat(1, split), heat(3, split));
  // Days that are all equal share one color.
  assert.deepEqual(quantiles([4, 4, 4], 5), []);
});

test("page file names are safe and never collide", () => {
  const slugs = pageSlugs(["~", ".claude", "a/app", "App", "app", "blog.example.kr", "한글", "--x--"]);
  assert.deepEqual(
    [...slugs.entries()],
    [
      ["~", "home"],
      [".claude", "claude"],
      ["a/app", "a-app"],
      ["App", "App"],
      ["app", "app-2"],
      ["blog.example.kr", "blog.example.kr"],
      ["한글", "repo"],
      ["--x--", "x"],
    ],
  );
});

test("a tree page is about one repository and links back to the forest", () => {
  const s = stringsFor("ko");
  const whole = fixture();
  const repo = whole.repos.find((entry) => entry.name === "alpha");
  assert.ok(repo);
  // Alpha was planted on January 5 and has commits on January 5 and March 10.
  const own = analyze(
    [
      {
        repo: "alpha",
        hash: "t1",
        email: "me@example.com",
        author: "Me",
        when: "2026-03-10T09:30:00+09:00",
        subject: "fix: tree page",
        changes: [],
      },
    ],
    new Map([["alpha", "2026-03-10T09:30:00+09:00"]]),
    { ...BASE, today: { year: 2026, month: 12, day: 25 }, firstWeek: 9 },
  );
  const html = renderPage(own, s, {
    letter: "편지는 나무 페이지에 싣지 않습니다.\n\nClaude",
    tree: { repo, back: "../index.html#forest", previous: null, next: { name: "beta & co", href: "beta.html" } },
  });
  assert.ok(html.includes('<h1 class="tree-title">alpha</h1>'));
  assert.ok(html.includes("<title>alpha · 2026년의 나이테</title>"));
  assert.ok(html.includes('<a class="back" href="../index.html#forest">'));
  assert.ok(html.includes('<a href="beta.html">') && html.includes("beta &amp; co"));
  assert.ok(html.includes(s.centerPlanted));
  // March 10 is in week 9, so the rings run from week 9 to week 51.
  assert.equal(own.meta.firstWeek, 9);
  assert.equal(html.split('class="ring"').length - 1, 52 - 9);
  assert.ok(html.includes('data-w="9"') && !html.includes('data-w="8"'));
  assert.ok(!html.includes('class="forest"'));
  assert.ok(!html.includes('class="letter"'));
  assert.ok(!html.includes('href="ring.svg"'));
});

test("the forest links each tree to its page and marks the trees that lean to the night", () => {
  const s = stringsFor("ko");
  const at = (repo: string, when: string, index: number): RawCommit => ({
    repo,
    hash: `${repo}-${index}`,
    email: "me@example.com",
    author: "Me",
    when,
    subject: `feat: ${repo} ${index}`,
    changes: [],
  });
  // Owl works around midnight. Lark works in the morning.
  const report = analyze(
    [
      at("owl", "2026-03-02T22:10:00+09:00", 1),
      at("owl", "2026-03-03T23:30:00+09:00", 2),
      at("owl", "2026-03-04T00:20:00+09:00", 3),
      at("owl", "2026-03-05T10:00:00+09:00", 4),
      at("lark", "2026-03-02T08:10:00+09:00", 1),
      at("lark", "2026-03-03T09:30:00+09:00", 2),
      at("lark", "2026-03-04T23:50:00+09:00", 3),
    ],
    new Map(),
    { ...BASE, today: { year: 2026, month: 12, day: 25 } },
  );
  const [owl, lark] = ["owl", "lark"].map((name) => report.repos.find((repo) => repo.name === name));
  assert.ok(owl && lark);
  assert.equal(owl.windowStart, 22);
  assert.equal(lark.windowStart, 7);
  assert.equal(leansToNight(owl), true);
  assert.equal(leansToNight(lark), false);

  const links = new Map([
    ["owl", "trees/owl.html"],
    ["lark", "trees/lark.html"],
  ]);
  const html = renderPage(report, s, { letter: null, links });
  assert.ok(html.includes('<a class="tree-link" href="trees/owl.html">'));
  assert.ok(html.includes('<td><a href="trees/lark.html">lark</a></td>'));
  assert.ok(html.includes('<section class="sec" id="forest">'));
  assert.equal(html.split('class="moon"').length - 1, 1);
  assert.ok(html.includes(s.forest.night("1")));
  // Without links the trees are plain figures.
  assert.ok(!renderPage(report, s, { letter: null }).includes('class="tree-link"'));
});

test("trees stand in planting order", () => {
  const report = fixture();
  // Alpha has a known birth in this year. Beta has no recorded birth, so it counts as an older tree.
  assert.deepEqual(
    plantingOrder(report.repos).map((repo) => repo.name),
    ["beta", "alpha"],
  );
});

test("the month-by-month table is on the main page only", () => {
  const s = stringsFor("ko");
  const report = fixture();
  const html = renderPage(report, s, { letter: null, links: new Map([["alpha", "trees/alpha.html"]]) });
  assert.ok(html.includes('<table class="chronicle">'));
  // The fixture covers the year up to December 25, so there are twelve rows.
  const table = html.slice(
    html.indexOf('<table class="chronicle">'),
    html.indexOf("</table>", html.indexOf('<table class="chronicle">')),
  );
  assert.equal(table.split("<tr>").length - 1, 13);
  // Alpha was planted in January and links to its page.
  assert.ok(table.includes('<td><span class="pair"><a href="trees/alpha.html">alpha</a></span></td>'));
  const repo = report.repos[0];
  assert.ok(repo);
  const treePage = renderPage(report, s, {
    letter: null,
    tree: { repo, back: "../index.html", previous: null, next: null },
  });
  assert.ok(!treePage.includes('<table class="chronicle">'));
});

test("a young tree shows only its own months, and a date fits its tile", () => {
  const s = stringsFor("ko");
  const whole = fixture();
  const repo = whole.repos.find((entry) => entry.name === "alpha");
  assert.ok(repo);
  // One commit on November 20, in week 46. The page starts at that week.
  const own = analyze(commitsOn(["2026-11-20"]), new Map([["alpha", "2026-11-20T10:00:00+09:00"]]), {
    ...BASE,
    today: { year: 2026, month: 12, day: 25 },
    firstWeek: 46,
  });
  const html = renderPage(own, s, {
    letter: null,
    tree: {
      repo: { ...repo, born: "2026-11-20", bornThisYear: true },
      back: "../index.html",
      previous: null,
      next: null,
    },
  });
  // November and December only.
  assert.equal(html.split('<svg class="shape"').length - 1, 2);
  // The planting date is not a plain number, so it takes the smaller size. The commit count does not.
  assert.ok(html.includes('<div class="tile-num long">11월 20일</div>'));
  assert.ok(html.includes('<div class="tile-num">1</div>'));
  // With one commit, most three-hour windows are empty, so no quietest window is named.
  assert.ok(html.includes("가장 바빴던 세 시간은 8시~11시입니다."));
  assert.ok(!html.includes("가장 조용했던"));
});

test("the quietest three hours are named when one window is the quietest", () => {
  const s = stringsFor("ko");
  // Every hour has two commits, except hours 3 to 5, which have none.
  const raw: RawCommit[] = [];
  let serial = 0;
  for (let hour = 0; hour < 24; hour++) {
    if (hour >= 3 && hour <= 5) continue;
    for (let n = 0; n < 2; n++) {
      raw.push({
        repo: "alpha",
        hash: `q${serial++}`,
        email: "me@example.com",
        author: "Me",
        when: `2026-03-0${n + 1}T${String(hour).padStart(2, "0")}:00:00+09:00`,
        subject: `feat: hour ${hour} number ${n}`,
        changes: [],
      });
    }
  }
  const report = analyze(raw, new Map(), { ...BASE, today: { year: 2026, month: 12, day: 25 } });
  const html = renderPage(report, s, { letter: null });
  assert.ok(html.includes("가장 조용했던 세 시간은 3시~6시입니다."));
});

test("the forest names the trees that stand out", () => {
  const s = stringsFor("ko");
  const at = (repo: string, day: string, index: number): RawCommit => ({
    repo,
    hash: `${repo}-${day}-${index}`,
    email: "me@example.com",
    author: "Me",
    when: `${day}T10:00:00+09:00`,
    subject: `feat: ${repo} ${index}`,
    changes: [],
  });
  const raw: RawCommit[] = [];
  // Elder: old, six commits on six days. Bulk: planted in March, eight commits on two days.
  for (let n = 0; n < 6; n++) raw.push(at("elder", `2026-0${n + 1}-10`, n));
  for (let n = 0; n < 8; n++) raw.push(at("bulk", n < 4 ? "2026-03-02" : "2026-03-03", n));
  // Sprout: planted last week, five commits on one day. It grows fastest for its age.
  for (let n = 0; n < 5; n++) raw.push(at("sprout", "2026-12-22", n));
  const report = analyze(
    raw,
    new Map([
      ["elder", "2019-04-01T10:00:00+09:00"],
      ["bulk", "2026-03-02T10:00:00+09:00"],
      ["sprout", "2026-12-22T10:00:00+09:00"],
    ]),
    { ...BASE, today: { year: 2026, month: 12, day: 25 } },
  );
  const html = renderPage(report, s, { letter: null, links: new Map([["sprout", "trees/sprout.html"]]) });
  const records = html.slice(html.indexOf('<div class="records"'), html.indexOf("<details>"));
  const names = [...records.matchAll(/class="record-name"[^>]*>([^<]+)</g)].map((match) => match[1]);
  // Largest, steadiest, fastest growing, oldest, youngest.
  assert.deepEqual(names, ["bulk", "elder", "sprout", "elder", "sprout"]);
  assert.ok(records.includes(s.forest.largestNote("8")));
  assert.ok(records.includes(s.forest.steadiestNote("6")));
  // Sprout was planted in week 50 of 52, so it has lived two weeks: five commits in two weeks.
  assert.ok(records.includes(s.forest.fastestNote("3")));
  assert.ok(records.includes(s.forest.plantedOn("2019년 4월 1일")));
  assert.ok(records.includes('<a class="record-name" href="trees/sprout.html">sprout</a>'));
  // A page about one repository has no records.
  const repo = report.repos[0];
  assert.ok(repo);
  const treePage = renderPage(report, s, {
    letter: null,
    tree: { repo, back: "../index.html", previous: null, next: null },
  });
  assert.ok(!treePage.includes('<div class="records"'));
});
