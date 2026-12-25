import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  classifyUserContent,
  listTranscripts,
  newSeen,
  peakOverlap,
  projectOf,
  readSession,
  summarizeSessions,
  type SessionScope,
} from "../src/sessions.ts";

const SCOPE: SessionScope = {
  repos: [
    { dir: "/home/me/.config-repo", name: ".config-repo" },
    { dir: "/home/me", name: "~" },
  ],
  roots: ["/home/me/personal"],
  home: "/home/me",
};

const RANGE = { from: Date.parse("2026-01-01T00:00:00Z"), to: Date.parse("2027-01-01T00:00:00Z") };
const ALPHA = "/home/me/personal/alpha";

function transcript(lines: object[]): string {
  const dir = mkdtempSync(join(tmpdir(), "naite-session-"));
  const file = join(dir, "session.jsonl");
  writeFileSync(file, `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);
  return file;
}

function prompt(uuid: string, timestamp: string, content: unknown, cwd = ALPHA): object {
  return { type: "user", cwd, uuid, timestamp, message: { content } };
}

test("a working directory maps to its project, or to nothing outside the scope", () => {
  assert.equal(projectOf("/home/me/personal/alpha", SCOPE), "alpha");
  assert.equal(projectOf("/home/me/personal/alpha/packages/core", SCOPE), "alpha");
  assert.equal(projectOf("/home/me/personal", SCOPE), "personal");
  assert.equal(projectOf("/home/me/.config-repo/skills", SCOPE), ".config-repo");
  assert.equal(projectOf("/home/me", SCOPE), "~");
  // The home repository does not claim everything below it.
  assert.equal(projectOf("/home/me/work/secret", SCOPE), null);
  assert.equal(projectOf("/home/me/personal-other/x", SCOPE), null);
});

test("the home directory as a root claims nothing below it", () => {
  const scope: SessionScope = {
    repos: [{ dir: "/home/me/.config-repo", name: ".config-repo" }],
    roots: ["/home/me"],
    home: "/home/me",
  };
  assert.equal(projectOf("/home/me/work/secret", scope), null);
  assert.equal(projectOf("/home/me", scope), null);
  assert.equal(projectOf("/home/me/.config-repo", scope), ".config-repo");
});

test("a session inside a nested repository belongs to the innermost one", () => {
  const scope: SessionScope = {
    repos: [
      { dir: "/code/app", name: "app" },
      { dir: "/code/app/vendor-lib", name: "vendor-lib" },
    ],
    roots: [],
    home: "/home/me",
  };
  assert.equal(projectOf("/code/app/vendor-lib/src", scope), "vendor-lib");
  assert.equal(projectOf("/code/app/src", scope), "app");
});

test("a repository keeps the name it was given", () => {
  const scope: SessionScope = { repos: [{ dir: "/code/b/app", name: "b/app" }], roots: [], home: "/home/me" };
  assert.equal(projectOf("/code/b/app/src", scope), "b/app");
});

test("only text that a person typed is a request", () => {
  assert.equal(classifyUserContent("please draw the ring"), "prompt");
  assert.equal(classifyUserContent("<div> 왜 깨져?"), "prompt");
  assert.equal(classifyUserContent("<command-name>/review</command-name>"), "command");
  assert.equal(classifyUserContent("<task-notification>done</task-notification>"), "none");
  assert.equal(classifyUserContent("<system-reminder>note</system-reminder>"), "none");
  assert.equal(classifyUserContent("[Request interrupted by user]"), "none");
  assert.equal(classifyUserContent([{ type: "tool_result", content: "x" }]), "none");
  assert.equal(
    classifyUserContent([
      { type: "text", text: "<ide_opened_file>a.ts</ide_opened_file>" },
      { type: "text", text: "fix this file" },
    ]),
    "prompt",
  );
  assert.equal(classifyUserContent([{ type: "text", text: "<ide_opened_file>a.ts</ide_opened_file>" }]), "none");
  assert.equal(classifyUserContent(undefined), "none");
});

test("a transcript is reduced to counts", async () => {
  const cwd = ALPHA;
  const file = transcript([
    prompt("u1", "2026-11-01T01:00:00Z", "please draw the ring"),
    { type: "user", cwd, uuid: "u2", timestamp: "2026-11-01T01:00:01Z", isMeta: true, message: { content: "meta" } },
    {
      type: "assistant",
      cwd,
      uuid: "a1",
      timestamp: "2026-11-01T01:00:10Z",
      message: {
        id: "m1",
        model: "claude-test",
        usage: { output_tokens: 10 },
        content: [{ type: "thinking", thinking: "..." }],
      },
    },
    {
      type: "assistant",
      cwd,
      uuid: "a2",
      timestamp: "2026-11-01T01:00:20Z",
      message: {
        id: "m1",
        model: "claude-test",
        usage: { output_tokens: 25 },
        content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "ls" } }],
      },
    },
    {
      type: "user",
      cwd,
      uuid: "u3",
      timestamp: "2026-11-01T01:00:21Z",
      toolUseResult: { stdout: "x" },
      message: { content: [{ type: "tool_result", tool_use_id: "t1", content: "x" }] },
    },
    {
      type: "assistant",
      cwd,
      uuid: "a3",
      timestamp: "2026-11-01T01:02:00Z",
      message: {
        id: "m2",
        model: "claude-test",
        usage: { output_tokens: 7 },
        content: [
          { type: "tool_use", id: "t2", name: "Skill", input: { skill: "example-skill" } },
          { type: "tool_use", id: "t3", name: "Agent", input: { subagent_type: "example-agent" } },
          { type: "tool_use", id: "t4", name: "mcp__docs__search", input: {} },
        ],
      },
    },
    prompt("u4", "2026-11-01T01:03:00Z", "<command-name>/review</command-name>"),
    prompt("u5", "2026-11-01T01:04:00Z", "<task-notification>done</task-notification>"),
    {
      type: "user",
      cwd,
      uuid: "u5b",
      timestamp: "2026-11-01T01:04:30Z",
      isCompactSummary: true,
      message: { content: "This session is being continued from a previous conversation." },
    },
    prompt("u6", "2026-11-01T02:00:00Z", "second request"),
    { type: "system", cwd, timestamp: "2026-11-01T02:00:01Z" },
    prompt("u7", "2025-06-01T00:00:00Z", "another year"),
  ]);

  const summary = await readSession(file, SCOPE, RANGE, newSeen());
  assert.ok(summary);
  assert.equal(summary.project, "alpha");
  assert.equal(summary.prompts, 2);
  assert.equal(summary.commands, 1);
  assert.equal(summary.assistantMessages, 2);
  assert.equal(summary.outputTokens, 32);
  assert.deepEqual([...summary.tools.entries()].sort(), [
    ["Agent", 1],
    ["Bash", 1],
    ["Skill", 1],
    ["docs:search", 1],
  ]);
  assert.deepEqual([...summary.skills.entries()], [["example-skill", 1]]);
  assert.deepEqual([...summary.agents.entries()], [["example-agent", 1]]);
  // 01:00:00 to 01:04:30 is one stretch of work. The pause before 02:00 is not counted.
  assert.equal(summary.activeMs, 4.5 * 60 * 1000);

  const report = summarizeSessions([summary]);
  assert.ok(report);
  assert.equal(report.sessions, 1);
  assert.equal(report.prompts, 2);
  assert.equal(report.toolCalls, 4);
  assert.equal(report.subagents, 1);
  assert.equal(report.projects[0]?.name, "alpha");
});

test("a tool result keeps the session alive while a long tool runs", async () => {
  const file = transcript([
    prompt("u1", "2026-11-01T01:00:00Z", "run the build"),
    {
      type: "assistant",
      cwd: ALPHA,
      uuid: "a1",
      timestamp: "2026-11-01T01:00:05Z",
      message: { id: "m1", model: "claude-test", content: [{ type: "tool_use", id: "t1", name: "Bash", input: {} }] },
    },
    {
      type: "user",
      cwd: ALPHA,
      uuid: "u2",
      timestamp: "2026-11-01T01:04:05Z",
      toolUseResult: { stdout: "ok" },
      message: { content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] },
    },
    {
      type: "assistant",
      cwd: ALPHA,
      uuid: "a2",
      timestamp: "2026-11-01T01:06:05Z",
      message: { id: "m2", model: "claude-test", content: [{ type: "text", text: "done" }] },
    },
  ]);
  const summary = await readSession(file, SCOPE, RANGE, newSeen());
  // Four minutes of tool time and two minutes of model time. No single gap is over five minutes.
  assert.equal(summary?.activeMs, (6 * 60 + 5) * 1000);
});

test("a session outside the scope is not counted", async () => {
  const file = transcript([prompt("u1", "2026-11-01T01:00:00Z", "confidential request", "/home/me/work/secret")]);
  assert.equal(await readSession(file, SCOPE, RANGE, newSeen()), null);
});

test("lines written after a session moves out of scope are not counted", async () => {
  const work = "/home/me/work/secret";
  const file = transcript([
    prompt("u1", "2026-11-01T01:00:00Z", "start in the personal project"),
    prompt("u2", "2026-11-01T01:01:00Z", "confidential request", work),
    {
      type: "assistant",
      cwd: work,
      uuid: "a1",
      timestamp: "2026-11-01T01:01:30Z",
      message: {
        id: "m1",
        model: "claude-test",
        usage: { output_tokens: 900 },
        content: [{ type: "tool_use", id: "t1", name: "Bash", input: {} }],
      },
    },
    // A line with no directory of its own belongs to the directory of the line before it.
    { type: "user", uuid: "u3", timestamp: "2026-11-01T01:02:00Z", message: { content: "still confidential" } },
    prompt("u4", "2026-11-01T01:03:00Z", "back in the personal project"),
  ]);
  const summary = await readSession(file, SCOPE, RANGE, newSeen());
  assert.ok(summary);
  assert.equal(summary.project, "alpha");
  assert.equal(summary.prompts, 2);
  assert.equal(summary.assistantMessages, 0);
  assert.equal(summary.outputTokens, 0);
  assert.equal(summary.tools.size, 0);
  // Only 01:00:00 and 01:03:00 are in scope, three minutes apart.
  assert.equal(summary.activeMs, 3 * 60 * 1000);
});

test("a session that starts out of scope and moves in is counted from there", async () => {
  const file = transcript([
    prompt("u1", "2026-11-01T01:00:00Z", "confidential request", "/home/me/work/secret"),
    prompt("u2", "2026-11-01T01:01:00Z", "now in the personal project"),
  ]);
  const summary = await readSession(file, SCOPE, RANGE, newSeen());
  assert.equal(summary?.prompts, 1);
  assert.equal(summary?.project, "alpha");
});

test("history copied into a resumed transcript is counted once", async () => {
  const history = [
    prompt("u1", "2026-11-01T01:00:00Z", "hello"),
    {
      type: "assistant",
      cwd: ALPHA,
      uuid: "a1",
      timestamp: "2026-11-01T01:02:00Z",
      message: { id: "m1", model: "claude-test", usage: { output_tokens: 5 }, content: [{ type: "text", text: "hi" }] },
    },
  ];
  const seen = newSeen();
  const first = await readSession(transcript(history), SCOPE, RANGE, seen);
  const resumed = await readSession(
    transcript([...history, prompt("u2", "2026-11-02T01:00:00Z", "one more thing")]),
    SCOPE,
    RANGE,
    seen,
  );
  assert.equal(first?.prompts, 1);
  assert.equal(first?.activeMs, 2 * 60 * 1000);
  assert.equal(resumed?.prompts, 1);
  assert.equal(resumed?.assistantMessages, 0);
  assert.equal(resumed?.activeMs, 0);
  assert.equal(resumed?.first, Date.parse("2026-11-02T01:00:00Z"));
  // A transcript that holds nothing new is dropped.
  assert.equal(await readSession(transcript(history), SCOPE, RANGE, seen), null);
});

test("a session belongs to each day that received one of its requests", async () => {
  // Two sessions start on different days. Both send their requests on November 2, local time.
  const day = (hour: number) => new Date(2026, 10, 2, hour, 0, 0).toISOString();
  const eve = new Date(2026, 10, 1, 23, 50, 0).toISOString();
  const first = await readSession(
    transcript([
      {
        type: "assistant",
        cwd: ALPHA,
        uuid: "a0",
        timestamp: eve,
        message: { id: "m0", model: "claude-test", content: [] },
      },
      prompt("u1", day(0), "one"),
      prompt("u2", day(1), "two"),
    ]),
    SCOPE,
    RANGE,
    newSeen(),
  );
  const second = await readSession(transcript([prompt("u3", day(9), "three")]), SCOPE, RANGE, newSeen());
  assert.ok(first && second);
  const report = summarizeSessions([first, second]);
  assert.deepEqual(report?.busiestDay, { date: "2026-11-02", prompts: 3, sessions: 2 });
});

test("a session with no typed request is left out of the summary", () => {
  assert.equal(summarizeSessions([]), null);
});

test("only top-level transcripts are listed", () => {
  const root = mkdtempSync(join(tmpdir(), "naite-projects-"));
  mkdirSync(join(root, "project-a", "session-1", "subagents"), { recursive: true });
  writeFileSync(join(root, "project-a", "session-1.jsonl"), "");
  writeFileSync(join(root, "project-a", "session-1", "subagents", "agent.jsonl"), "");
  writeFileSync(join(root, "project-a", "notes.txt"), "");
  assert.deepEqual(listTranscripts(root), [join(root, "project-a", "session-1.jsonl")]);
  assert.deepEqual(listTranscripts(join(root, "missing")), []);
});

test("the peak is the largest number of stretches that overlap", () => {
  assert.equal(peakOverlap([]), null);
  assert.deepEqual(peakOverlap([[0, 10]]), { count: 1, at: 0 });
  assert.deepEqual(
    peakOverlap([
      [0, 10],
      [5, 20],
      [8, 9],
      [30, 40],
    ]),
    { count: 3, at: 8 },
  );
  // Stretches that only touch count as overlapping at that instant.
  assert.deepEqual(
    peakOverlap([
      [0, 10],
      [10, 20],
    ]),
    { count: 2, at: 10 },
  );
});

test("a pause over five minutes splits a session into stretches", async () => {
  const at = (minute: number) => new Date(2026, 10, 3, 9, minute, 0).toISOString();
  const first = await readSession(
    transcript([prompt("s1", at(0), "one"), prompt("s2", at(3), "two"), prompt("s3", at(30), "three")]),
    SCOPE,
    RANGE,
    newSeen(),
  );
  assert.ok(first);
  assert.deepEqual(first.stretches, [
    [Date.parse(at(0)), Date.parse(at(3))],
    [Date.parse(at(30)), Date.parse(at(30))],
  ]);
  const second = await readSession(
    transcript([prompt("s4", at(1), "four"), prompt("s5", at(2), "five")]),
    SCOPE,
    RANGE,
    newSeen(),
  );
  assert.ok(second);
  assert.deepEqual(summarizeSessions([first, second])?.peak, { sessions: 2, date: "2026-11-03", time: "09:01" });
});
