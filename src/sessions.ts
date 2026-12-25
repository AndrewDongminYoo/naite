import { createReadStream, readdirSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { ranked } from "./analyze.ts";
import { isoDate } from "./dates.ts";
import type { SessionReport } from "./report.ts";

/** One Claude Code transcript file, reduced to counts. No message text is kept. */
export type SessionSummary = {
  project: string;
  first: number;
  last: number;
  activeMs: number;
  /** Stretches of continuous work as [start, end] times. A pause over five minutes ends a stretch. */
  stretches: [start: number, end: number][];
  prompts: number;
  commands: number;
  promptTimes: number[];
  assistantMessages: number;
  outputTokens: number;
  tools: Map<string, number>;
  skills: Map<string, number>;
  agents: Map<string, number>;
  models: Map<string, number>;
};

export type SessionScope = {
  /** Repositories that are being drawn. A session line counts when it ran inside one of them. */
  repos: { dir: string; name: string }[];
  /** A line also counts when it ran in a root directory or anywhere below it. */
  roots: string[];
  /**
   * The home directory holds everything else on the machine.
   * As a repository it matches only a session started exactly there, and as a root it matches nothing.
   */
  home: string;
};

/** Identifiers already counted, shared across files, because a resumed session copies its history. */
export type Seen = { lines: Set<string>; messages: Map<string, number>; blocks: Set<string> };

export function newSeen(): Seen {
  return { lines: new Set(), messages: new Map(), blocks: new Set() };
}

const IDLE_GAP_MS = 5 * 60 * 1000;

/** Text the harness writes into the user role. A person did not type it. */
const HARNESS_TEXT =
  /^\s*(?:<(?:command-[a-z]+|local-command-[a-z]+|task-notification|system-reminder|user-prompt-submit-hook|bash-(?:input|stdout|stderr)|agent-message|teammate-message|ide_[a-z_]+)[\s>]|\[Request interrupted|Caveat:)/;

function bump(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

/** Name of the project a working directory belongs to, or null when it is out of scope. */
export function projectOf(cwd: string, scope: SessionScope): string | null {
  const dir = resolve(cwd);
  const home = resolve(scope.home);
  // The innermost repository wins, so a repository nested in another one keeps its own sessions.
  let innermost: { name: string; depth: number } | null = null;
  for (const repo of scope.repos) {
    const base = resolve(repo.dir);
    const inside = base === home ? dir === base : dir === base || dir.startsWith(base + sep);
    if (inside && (!innermost || base.length > innermost.depth)) innermost = { name: repo.name, depth: base.length };
  }
  if (innermost) return innermost.name;
  for (const root of scope.roots) {
    const base = resolve(root);
    if (base === home) continue;
    if (dir === base) return base.slice(base.lastIndexOf(sep) + 1);
    if (dir.startsWith(base + sep)) return dir.slice(base.length + 1).split(sep)[0] as string;
  }
  return null;
}

function shortToolName(name: string): string {
  const match = /^mcp__(.+?)__(.+)$/.exec(name);
  return match ? `${match[1]}:${match[2]}` : name;
}

type Line = {
  type?: string;
  cwd?: string;
  timestamp?: string;
  uuid?: string;
  isMeta?: boolean;
  isSidechain?: boolean;
  isCompactSummary?: boolean;
  message?: {
    id?: string;
    model?: string;
    content?: unknown;
    usage?: { output_tokens?: number };
  };
};

type Block = { type?: string; id?: string; name?: string; text?: string; input?: Record<string, unknown> };

/** What a user-role line holds: a request someone typed, a slash command, or neither. */
export function classifyUserContent(content: unknown): "prompt" | "command" | "none" {
  let texts: string[];
  if (typeof content === "string") texts = [content];
  else if (Array.isArray(content)) {
    const blocks = content as Block[];
    if (blocks.some((block) => block.type === "tool_result")) return "none";
    texts = blocks.filter((block) => block.type === "text").map((block) => block.text ?? "");
  } else return "none";
  if (texts.some((text) => text.includes("<command-name>"))) return "command";
  return texts.some((text) => text.trim() !== "" && !HARNESS_TEXT.test(text)) ? "prompt" : "none";
}

/**
 * Read one transcript. Returns null when no line of it ran inside the scope.
 * The working directory is checked on every line, because a session can move to another directory.
 */
export async function readSession(
  file: string,
  scope: SessionScope,
  range: { from: number; to: number },
  seen: Seen,
): Promise<SessionSummary | null> {
  const summary: SessionSummary = {
    project: "",
    first: 0,
    last: 0,
    activeMs: 0,
    stretches: [],
    prompts: 0,
    commands: 0,
    promptTimes: [],
    assistantMessages: 0,
    outputTokens: 0,
    tools: new Map(),
    skills: new Map(),
    agents: new Map(),
    models: new Map(),
  };
  const projects = new Map<string, string | null>();
  let project: string | null = null;
  let stretchStart = 0;
  const stream = createReadStream(file, { encoding: "utf8" });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const text of lines) {
      // Most lines are bookkeeping. Skip them before paying for a parse.
      if (!text.includes('"type":"user"') && !text.includes('"type":"assistant"')) continue;
      let line: Line;
      try {
        line = JSON.parse(text) as Line;
      } catch {
        continue;
      }
      if (line.type !== "user" && line.type !== "assistant") continue;

      if (line.cwd) {
        let known = projects.get(line.cwd);
        if (known === undefined) {
          known = projectOf(line.cwd, scope);
          projects.set(line.cwd, known);
        }
        project = known;
      }
      if (!project) continue;

      if (line.isSidechain || !line.timestamp) continue;
      const at = Date.parse(line.timestamp);
      if (!Number.isFinite(at) || at < range.from || at >= range.to) continue;
      if (line.uuid) {
        if (seen.lines.has(line.uuid)) continue;
        seen.lines.add(line.uuid);
      }
      if (!summary.project) summary.project = project;

      if (line.type === "user") {
        const kind = line.isMeta || line.isCompactSummary ? "none" : classifyUserContent(line.message?.content);
        if (kind === "command") summary.commands++;
        else if (kind === "prompt") {
          summary.prompts++;
          summary.promptTimes.push(at);
        }
      } else {
        const message = line.message;
        if (message?.id && message.model !== "<synthetic>") {
          const tokens = message.usage?.output_tokens ?? 0;
          const before = seen.messages.get(message.id);
          if (before === undefined) {
            summary.assistantMessages++;
            if (message.model) bump(summary.models, message.model);
          }
          // One message is written once per content block. The largest count is the final one.
          if (before === undefined || tokens > before) {
            summary.outputTokens += tokens - (before ?? 0);
            seen.messages.set(message.id, tokens);
          }
          for (const block of Array.isArray(message.content) ? (message.content as Block[]) : []) {
            if (block.type !== "tool_use" || !block.name) continue;
            if (block.id) {
              if (seen.blocks.has(block.id)) continue;
              seen.blocks.add(block.id);
            }
            bump(summary.tools, shortToolName(block.name));
            if (block.name === "Skill" && typeof block.input?.skill === "string") {
              bump(summary.skills, block.input.skill);
            }
            if (block.name === "Agent" || block.name === "Task") {
              const kind = block.input?.subagent_type;
              bump(summary.agents, typeof kind === "string" ? kind : "general-purpose");
            }
          }
        }
      }

      // Every line marks a moment the session was alive, tool results included.
      if (summary.first === 0) {
        summary.first = at;
        stretchStart = at;
      }
      if (summary.last !== 0 && at > summary.last) {
        if (at - summary.last <= IDLE_GAP_MS) summary.activeMs += at - summary.last;
        else {
          summary.stretches.push([stretchStart, summary.last]);
          stretchStart = at;
        }
      }
      if (at > summary.last) summary.last = at;
    }
  } finally {
    lines.close();
    stream.destroy();
  }
  if (summary.first === 0) return null;
  summary.stretches.push([stretchStart, summary.last]);
  return summary;
}

/** Transcript files directly inside each project directory. Subagent transcripts sit deeper and are not read. */
export function listTranscripts(dir: string): string[] {
  const files: string[] = [];
  let projects: string[] = [];
  try {
    projects = readdirSync(dir).sort();
  } catch {
    return files;
  }
  for (const project of projects) {
    const path = join(dir, project);
    let entries: string[] = [];
    try {
      if (!statSync(path).isDirectory()) continue;
      entries = readdirSync(path).sort();
    } catch {
      continue;
    }
    for (const entry of entries) if (entry.endsWith(".jsonl")) files.push(join(path, entry));
  }
  return files;
}

export async function readSessions(
  dir: string,
  scope: SessionScope,
  year: number,
  onProgress?: (done: number, total: number) => void,
): Promise<SessionSummary[]> {
  const range = { from: new Date(year, 0, 1).getTime(), to: new Date(year + 1, 0, 1).getTime() };
  const seen = newSeen();
  const files = listTranscripts(dir);
  const summaries: SessionSummary[] = [];
  let done = 0;
  for (const file of files) {
    const summary = await readSession(file, scope, range, seen);
    if (summary) summaries.push(summary);
    onProgress?.(++done, files.length);
  }
  return summaries;
}

function localDay(at: number): string {
  const date = new Date(at);
  return isoDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** The largest number of stretches that overlap, and the moment that number is first reached. */
export function peakOverlap(stretches: [number, number][]): { count: number; at: number } | null {
  const events: [at: number, change: number][] = [];
  for (const [start, end] of stretches) events.push([start, 1], [end, -1]);
  // At the same instant a start is counted before an end, so touching stretches overlap.
  events.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let open = 0;
  let best: { count: number; at: number } | null = null;
  for (const [at, change] of events) {
    open += change;
    if (!best || open > best.count) best = { count: open, at };
  }
  return best;
}

function merge(target: Map<string, number>, source: Map<string, number>): void {
  for (const [key, count] of source) target.set(key, (target.get(key) ?? 0) + count);
}

/** Fold the per-file summaries into one report. Sessions with no typed request are left out. */
export function summarizeSessions(all: SessionSummary[]): SessionReport | null {
  const sessions = all.filter((session) => session.prompts > 0);
  if (sessions.length === 0) return null;
  const byHour = new Array<number>(24).fill(0);
  const byDay = new Map<string, number>();
  const sessionsByDay = new Map<string, number>();
  const tools = new Map<string, number>();
  const skills = new Map<string, number>();
  const agents = new Map<string, number>();
  const models = new Map<string, number>();
  const projects = new Map<string, { sessions: number; prompts: number }>();
  let first = Infinity;
  let last = 0;
  let activeMs = 0;
  let prompts = 0;
  let commands = 0;
  let assistantMessages = 0;
  let outputTokens = 0;
  let longest: SessionSummary | null = null;

  for (const session of sessions) {
    first = Math.min(first, session.first);
    last = Math.max(last, session.last);
    activeMs += session.activeMs;
    prompts += session.prompts;
    commands += session.commands;
    assistantMessages += session.assistantMessages;
    outputTokens += session.outputTokens;
    merge(tools, session.tools);
    merge(skills, session.skills);
    merge(agents, session.agents);
    merge(models, session.models);
    const project = projects.get(session.project) ?? { sessions: 0, prompts: 0 };
    project.sessions++;
    project.prompts += session.prompts;
    projects.set(session.project, project);
    // A session belongs to every day that received one of its requests, not only to the day it started.
    const days = new Set<string>();
    for (const at of session.promptTimes) {
      (byHour[new Date(at).getHours()] as number)++;
      const day = localDay(at);
      bump(byDay, day);
      days.add(day);
    }
    for (const day of days) bump(sessionsByDay, day);
    if (!longest || session.activeMs > longest.activeMs) longest = session;
  }

  const busiest = ranked(byDay, 1)[0];
  const peak = peakOverlap(sessions.flatMap((session) => session.stretches));
  const peakTime = peak ? new Date(peak.at) : null;
  const count = (map: Map<string, number>) => [...map.values()].reduce((sum, value) => sum + value, 0);
  return {
    from: localDay(first),
    to: localDay(last),
    sessions: sessions.length,
    prompts,
    commands,
    assistantMessages,
    toolCalls: count(tools),
    subagents: count(agents),
    outputTokens,
    activeHours: activeMs / 3_600_000,
    activeDays: byDay.size,
    byHour,
    byDay: Object.fromEntries([...byDay.entries()].sort()),
    tools: ranked(tools, 10),
    skills: ranked(skills, 8),
    agents: ranked(agents, 6),
    models: ranked(models, 6),
    projects: [...projects.entries()]
      .map(([name, value]) => ({ name, ...value }))
      .sort((a, b) => b.prompts - a.prompts || a.name.localeCompare(b.name))
      .slice(0, 10),
    busiestDay: busiest
      ? { date: busiest[0], prompts: busiest[1], sessions: sessionsByDay.get(busiest[0]) ?? 0 }
      : null,
    peak:
      peak && peakTime
        ? {
            sessions: peak.count,
            date: localDay(peak.at),
            time: `${String(peakTime.getHours()).padStart(2, "0")}:${String(peakTime.getMinutes()).padStart(2, "0")}`,
          }
        : null,
    longest: longest
      ? {
          project: longest.project,
          date: localDay(longest.first),
          prompts: longest.prompts,
          hours: longest.activeMs / 3_600_000,
        }
      : null,
  };
}
