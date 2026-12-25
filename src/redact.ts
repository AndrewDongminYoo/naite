import type { Pair, Report } from "./report.ts";
import { plantingOrder } from "./render/ring.ts";

/**
 * A public name for every repository: tree-01 is the oldest tree, in planting order.
 * The same map serves the main report and the page of each repository, so links stay consistent.
 */
export function aliasesFor(report: Report): Map<string, string> {
  const order = plantingOrder(report.repos);
  const width = Math.max(2, String(order.length).length);
  return new Map(order.map((repo, index) => [repo.name, `tree-${String(index + 1).padStart(width, "0")}`]));
}

/** The types that Conventional Commits and its common presets define. Any other type is a word the author chose. */
const STANDARD_TYPES = new Set([
  "build",
  "chore",
  "ci",
  "docs",
  "feat",
  "fix",
  "perf",
  "refactor",
  "revert",
  "style",
  "test",
]);

/** Row that holds every commit type outside the standard set. */
export const OTHER_TYPE = "other";

/**
 * A copy of the report that is safe to publish.
 *
 * Removed: commit subjects, commit scopes, the names of other authors, author emails,
 * and the names of skills and subagents. Replaced: every repository and project name.
 * Folded into one row: commit types outside the standard set, and tools that come from a connected server.
 * Both are words that someone chose, and they can name a client or a product.
 * Kept: every count, date and hour, the standard commit types, the languages, the emoji and the model names.
 */
export function redact(report: Report, aliases: Map<string, string>): Report {
  const copy = structuredClone(report);
  let unknown = 0;
  // A session can run in a directory that holds no repository of the report. It gets a name of its own.
  const projectAliases = new Map<string, string>();
  const alias = (name: string): string => {
    const known = aliases.get(name) ?? projectAliases.get(name);
    if (known) return known;
    const made = `project-${String(++unknown).padStart(2, "0")}`;
    projectAliases.set(name, made);
    return made;
  };
  const pairs = (list: Pair[]): Pair[] => list.map(([name, count]): Pair => [alias(name), count]);

  copy.meta.authors = [];
  for (const repo of copy.repos) {
    repo.name = alias(repo.name);
    if (repo.topType !== null && !STANDARD_TYPES.has(repo.topType)) repo.topType = OTHER_TYPE;
  }
  const types = new Map<string, number>();
  for (const [name, count] of copy.types) {
    const shown = STANDARD_TYPES.has(name) ? name : OTHER_TYPE;
    types.set(shown, (types.get(shown) ?? 0) + count);
  }
  copy.types = [...types.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const week of copy.weeks) week.top = pairs(week.top);
  for (const month of copy.byMonth) {
    month.top = pairs(month.top);
    month.planted = month.planted.map(alias);
  }
  if (copy.busiestDay) {
    copy.busiestDay.repos = pairs(copy.busiestDay.repos);
    copy.busiestDay.subjects = [];
  }
  for (const moment of [copy.firstCommit, copy.lastCommit]) {
    if (!moment) continue;
    moment.repo = alias(moment.repo);
    moment.subject = "";
  }
  copy.scopes = [];
  copy.others = [];

  const sessions = copy.sessions;
  if (sessions) {
    for (const project of sessions.projects) project.name = alias(project.name);
    if (sessions.longest) sessions.longest.project = alias(sessions.longest.project);
    sessions.skills = [];
    sessions.agents = [];
    const tools = new Map<string, number>();
    for (const [name, count] of sessions.tools) {
      const shown = name.includes(":") ? "MCP" : name;
      tools.set(shown, (tools.get(shown) ?? 0) + count);
    }
    sessions.tools = [...tools.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }
  return copy;
}
