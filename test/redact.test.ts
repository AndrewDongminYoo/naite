import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { analyze, type AnalyzeOptions } from "../src/analyze.ts";
import type { RawCommit } from "../src/git.ts";
import { aliasesFor, redact } from "../src/redact.ts";
import { stringsFor } from "../src/render/strings.ts";
import type { Report, SessionReport } from "../src/report.ts";
import { buildSite, unexpectedFiles } from "../src/site.ts";

/** Every string below must be absent from a redacted run. Each one appears in the plain run. */
const PRIVATE = [
  "secret-client-app",
  "private-notes",
  "ACME",
  "TOPSECRET",
  "billing",
  "Jane Collaborator",
  "private.example",
  "unlisted-project",
  "internal-deploy-skill",
  "corp-reviewer",
  "corp-db",
  "jira",
  "acmeproj",
];

/** The email of another author is never printed, with or without redaction. */
const NEVER_PRINTED = ["corp.example"];

const OPTIONS: AnalyzeOptions = {
  year: 2026,
  name: "Me",
  authors: ["me@private.example"],
  today: { year: 2026, month: 12, day: 25 },
  generatedAt: "2026-12-25T04:00:00.000Z",
  repositoriesScanned: 2,
};

function history(): { raw: RawCommit[]; births: Map<string, string | null> } {
  let serial = 0;
  const commit = (
    repo: string,
    when: string,
    subject: string,
    email = "me@private.example",
    author = "Me",
  ): RawCommit => ({
    repo,
    hash: `h${serial++}`,
    email,
    author,
    when,
    subject,
    changes: [{ path: "lib/main.dart", ins: 9, del: 2, binary: false }],
  });
  return {
    raw: [
      commit("secret-client-app", "2026-02-03T10:00:00+09:00", "feat(billing): add ACME invoice export"),
      commit("secret-client-app", "2026-02-03T11:00:00+09:00", "fix: hide the TOPSECRET flag"),
      commit("private-notes", "2026-05-10T22:30:00+09:00", "docs(billing): note the ACME contract"),
      // A type outside the standard set is a word the author chose.
      commit("private-notes", "2026-05-12T09:00:00+09:00", "acmeproj: log the weekly call"),
      commit("private-notes", "2026-05-13T09:00:00+09:00", "acmeproj: log the review"),
      commit("private-notes", "2026-05-11T23:10:00+09:00", "chore: tidy", "jane@corp.example", "Jane Collaborator"),
    ],
    births: new Map([
      ["secret-client-app", "2026-02-03T10:00:00+09:00"],
      ["private-notes", "2024-01-01T10:00:00+09:00"],
    ]),
  };
}

const SESSIONS: SessionReport = {
  from: "2026-11-01",
  to: "2026-12-25",
  sessions: 3,
  prompts: 12,
  commands: 1,
  assistantMessages: 40,
  toolCalls: 16,
  subagents: 2,
  outputTokens: 5000,
  activeHours: 2.5,
  activeDays: 2,
  byHour: new Array<number>(24).fill(0),
  byDay: { "2026-11-01": 12 },
  tools: [
    ["Bash", 10],
    ["corp-db:query", 4],
    ["jira:search", 2],
  ],
  skills: [["internal-deploy-skill", 3]],
  agents: [["corp-reviewer", 2]],
  models: [["claude-test", 40]],
  projects: [
    { name: "secret-client-app", sessions: 2, prompts: 9 },
    { name: "unlisted-project", sessions: 1, prompts: 3 },
  ],
  busiestDay: { date: "2026-11-01", prompts: 12, sessions: 3 },
  peak: { sessions: 2, date: "2026-11-01", time: "10:00" },
  longest: { project: "unlisted-project", date: "2026-11-01", prompts: 3, hours: 1.2 },
};

function report(): Report {
  const { raw, births } = history();
  const built = analyze(raw, births, OPTIONS);
  built.sessions = structuredClone(SESSIONS);
  return built;
}

function site(redacted: boolean): Map<string, string> {
  const { raw, births } = history();
  return buildSite({
    raw,
    births,
    report: report(),
    analyzeOptions: OPTIONS,
    strings: stringsFor("ko"),
    letter: "가장 큰 나무는 {{largestRepo}}입니다.\n\nClaude",
    redact: redacted,
  });
}

test("the plain run holds every private string, so the check below can fail", () => {
  const everything = [...site(false).entries()].map(([path, content]) => `${path}\n${content}`).join("\n");
  for (const text of PRIVATE) assert.ok(everything.includes(text), text);
  for (const text of NEVER_PRINTED) assert.ok(!everything.includes(text), text);
});

test("a redacted run holds none of the private strings, in any file or file name", () => {
  const files = site(true);
  for (const [path, content] of files) {
    for (const text of [...PRIVATE, ...NEVER_PRINTED]) {
      assert.ok(!path.includes(text), `${text} in the name ${path}`);
      assert.ok(!content.includes(text), `${text} in ${path}`);
    }
  }
});

test("a redacted run keeps its shape and its counts", () => {
  const plain = site(false);
  const files = site(true);
  assert.deepEqual([...files.keys()].sort(), [
    "index.html",
    "report.json",
    "ring.svg",
    "trees/tree-01.html",
    "trees/tree-02.html",
  ]);
  assert.deepEqual([...plain.keys()].sort(), [
    "index.html",
    "report.json",
    "ring.svg",
    "trees/private-notes.html",
    "trees/secret-client-app.html",
  ]);
  const index = files.get("index.html") as string;
  // The older tree is tree-01. The forest links to both pages.
  assert.ok(index.includes('<a class="tree-link" href="trees/tree-01.html">'));
  assert.ok(index.includes('<a class="tree-link" href="trees/tree-02.html">'));
  // The letter quotes the public name.
  assert.ok(index.includes("가장 큰 나무는 tree-01입니다."));
  assert.ok((files.get("trees/tree-02.html") as string).includes('<h1 class="tree-title">tree-02</h1>'));

  const shown = JSON.parse(files.get("report.json") as string) as Report;
  const original = report();
  assert.equal(shown.totals.commits, original.totals.commits);
  assert.equal(shown.totals.otherCommits, 1);
  assert.deepEqual(shown.byHour, original.byHour);
  // The two commits with a type of the author's own are counted under one neutral name.
  assert.deepEqual(original.types[0], ["acmeproj", 2]);
  assert.deepEqual(shown.types, [
    ["other", 2],
    ["docs", 1],
    ["feat", 1],
    ["fix", 1],
  ]);
  assert.equal(shown.repos.find((repo) => repo.name === "tree-01")?.topType, "other");
  assert.deepEqual(shown.meta.authors, []);
  assert.deepEqual(shown.others, []);
  assert.deepEqual(shown.scopes, []);
  assert.deepEqual(
    shown.repos.map((repo) => [repo.name, repo.commits]),
    [
      ["tree-01", 3],
      ["tree-02", 2],
    ],
  );
  assert.deepEqual(shown.sessions?.tools, [
    ["Bash", 10],
    ["MCP", 6],
  ]);
  assert.deepEqual(shown.sessions?.projects, [
    { name: "tree-02", sessions: 2, prompts: 9 },
    { name: "project-01", sessions: 1, prompts: 3 },
  ]);
  assert.equal(shown.sessions?.longest?.project, "project-01");
  assert.deepEqual(shown.sessions?.skills, []);
  assert.deepEqual(shown.sessions?.agents, []);
});

test("redacting leaves the original report as it was", () => {
  const original = report();
  const before = JSON.stringify(original);
  redact(original, aliasesFor(original));
  assert.equal(JSON.stringify(original), before);
});

test("public names follow the planting order and stay as wide as the forest needs", () => {
  const original = report();
  assert.deepEqual(
    [...aliasesFor(original)],
    [
      ["private-notes", "tree-01"],
      ["secret-client-app", "tree-02"],
    ],
  );
});

test("a redacted run can tell that a directory still holds pages of a plain run", () => {
  const dir = mkdtempSync(join(tmpdir(), "naite-out-"));
  const write = (files: Map<string, string>) => {
    for (const [path, content] of files) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), content);
    }
  };
  const redacted = site(true);
  // An empty directory, and one that does not exist, hold nothing unexpected.
  assert.deepEqual(unexpectedFiles(dir, redacted.keys()), []);
  assert.deepEqual(unexpectedFiles(join(dir, "missing"), redacted.keys()), []);

  // After a plain run, the pages named after the real repositories are still there.
  write(site(false));
  assert.deepEqual(unexpectedFiles(dir, redacted.keys()), ["trees/private-notes.html", "trees/secret-client-app.html"]);

  // A file that the system adds can list old file names, so it is reported too.
  writeFileSync(join(dir, ".DS_Store"), "");
  assert.equal(unexpectedFiles(dir, redacted.keys()).includes(".DS_Store"), true);

  // A second redacted run into its own directory finds nothing unexpected.
  const clean = mkdtempSync(join(tmpdir(), "naite-public-"));
  for (const [path, content] of redacted) {
    mkdirSync(dirname(join(clean, path)), { recursive: true });
    writeFileSync(join(clean, path), content);
  }
  assert.deepEqual(unexpectedFiles(clean, redacted.keys()), []);
});

test("the folded rows hold every type and every tool, also the ones below the rows a page shows", () => {
  // Fourteen types of the author's own, one commit each, beside the standard ones.
  let serial = 0;
  const raw: RawCommit[] = [];
  const add = (subject: string) =>
    raw.push({
      repo: "alpha",
      hash: `f${serial++}`,
      email: "me@private.example",
      author: "Me",
      when: "2026-06-01T10:00:00+09:00",
      subject,
      changes: [],
    });
  for (let n = 0; n < 14; n++) add(`custom${String.fromCharCode(97 + n)}: one`);
  for (let n = 0; n < 20; n++) add(`feat: number ${n}`);
  const built = analyze(raw, new Map(), OPTIONS);
  assert.equal(built.types.length, 15);
  built.sessions = structuredClone(SESSIONS);
  built.sessions.tools = [
    ["Bash", 50],
    ...Array.from({ length: 12 }, (_, n): [string, number] => [`server${n}:tool`, 2]),
  ];
  const shown = redact(built, aliasesFor(built));
  assert.deepEqual(shown.types, [
    ["feat", 20],
    ["other", 14],
  ]);
  assert.deepEqual(shown.sessions?.tools, [
    ["Bash", 50],
    ["MCP", 24],
  ]);
});
