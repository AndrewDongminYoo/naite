import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

export type FileChange = { path: string; ins: number; del: number; binary: boolean };

export type RawCommit = {
  repo: string;
  hash: string;
  email: string;
  author: string;
  /** Author date exactly as git recorded it, for example 2026-12-25T13:10:30+09:00. */
  when: string;
  subject: string;
  changes: FileChange[];
};

const RECORD = "\x1e";
const FIELD = "\x1f";
const LOG_FORMAT = "%x1e%H%x1f%ae%x1f%an%x1f%ad%x1f%s";

/**
 * Settings given on the command line, where they win over a repository's own config.
 * A scanned repository may come from an archive that someone else prepared, and its config
 * can name programs for git to run. These turn off every such program a read can reach.
 */
const SAFE_CONFIG = [
  "core.quotepath=off",
  "core.fsmonitor=false",
  "core.hooksPath=/dev/null",
  "log.showSignature=false",
  "protocol.allow=never",
];

/**
 * The only transport git may use, named freshly for each run.
 * A fixed name could be matched by a prepared config that defines a helper of that name. A random one cannot.
 */
const DENIED_TRANSPORT = `deny-${randomUUID()}`;

/** Environment added to every git call. */
export function gitEnvironment(): Record<string, string> {
  return {
    // The complete list of transports. Config cannot widen it, and nothing answers to this name.
    GIT_ALLOW_PROTOCOL: DENIED_TRANSPORT,
    // A partial clone must not fetch what it lacks. Git before 2.45 does not know this variable.
    GIT_NO_LAZY_FETCH: "1",
    GIT_OPTIONAL_LOCKS: "0",
    GIT_TERMINAL_PROMPT: "0",
  };
}

/** The full argument list for one git call in `repo`. */
export function gitArguments(repo: string, args: string[]): string[] {
  return [...SAFE_CONFIG.flatMap((setting) => ["-c", setting]), "-C", repo, ...args];
}

/**
 * Run a read-only git command.
 * Optional locks stay off so a busy repository is never touched, a partial clone is not allowed
 * to fetch what it lacks, and git never stops to ask for a password.
 */
export function git(repo: string, args: string[]): Promise<string> {
  return new Promise((resolveOutput, reject) => {
    const child = spawn("git", gitArguments(repo, args), {
      env: { ...process.env, ...gitEnvironment() },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks: Buffer[] = [];
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolveOutput(Buffer.concat(chunks).toString("utf8"));
      else reject(new Error(`git ${args[0]} failed in ${repo}: ${stderr.trim()}`));
    });
  });
}

/**
 * A repository is a directory that holds its own `.git` directory.
 * Linked worktrees and submodules hold a `.git` file instead and repeat history, so they are skipped.
 */
export function isRepository(dir: string): boolean {
  const marker = join(dir, ".git");
  try {
    return existsSync(marker) && statSync(marker).isDirectory();
  } catch {
    return false;
  }
}

/** Repositories directly under each root, plus every explicit path, in a stable order. */
export function discoverRepos(roots: string[], explicit: string[]): string[] {
  const found = new Set<string>();
  for (const root of roots) {
    const base = resolve(root);
    let entries: string[] = [];
    try {
      entries = readdirSync(base);
    } catch {
      continue;
    }
    for (const entry of entries.sort()) {
      const dir = join(base, entry);
      if (isRepository(dir)) found.add(dir);
    }
  }
  for (const path of explicit) {
    const dir = resolve(path);
    if (isRepository(dir)) found.add(dir);
  }
  return [...found];
}

/** Display name of a repository: its directory name, or `~` for the home directory. */
export function repoName(dir: string, home: string): string {
  return resolve(dir) === resolve(home) ? "~" : basename(dir);
}

export function parseLog(text: string, repo: string): RawCommit[] {
  const commits: RawCommit[] = [];
  for (const record of text.split(RECORD)) {
    if (!record.trim()) continue;
    const lines = record.split("\n");
    const header = (lines[0] ?? "").split(FIELD);
    if (header.length < 5) continue;
    const [hash, email, author, when] = header as [string, string, string, string];
    // The subject is the last field and may itself hold a separator character.
    const subject = header.slice(4).join(FIELD);
    const changes: FileChange[] = [];
    for (const line of lines.slice(1)) {
      const match = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line);
      if (!match) continue;
      const binary = match[1] === "-";
      changes.push({
        path: finalPath(unquotePath(match[3] as string)),
        ins: binary ? 0 : Number(match[1]),
        del: binary ? 0 : Number(match[2]),
        binary,
      });
    }
    commits.push({ repo, hash, email: email.toLowerCase(), author, when, subject, changes });
  }
  return commits;
}

/**
 * Names for a set of repositories. Two directories with the same name get their parent directory
 * in front, so that they are never drawn as one tree.
 */
export function repoNames(dirs: string[], home: string): Map<string, string> {
  const label = (dir: string, depth: number): string => {
    if (depth === 0) return repoName(dir, home);
    return depth === 1 ? `${basename(dirname(dir))}/${basename(dir)}` : resolve(dir);
  };
  const names = new Map<string, string>();
  for (const dir of dirs) names.set(dir, label(dir, 0));
  for (const depth of [1, 2]) {
    const counts = new Map<string, number>();
    for (const name of names.values()) counts.set(name, (counts.get(name) ?? 0) + 1);
    for (const dir of dirs) if ((counts.get(names.get(dir) as string) ?? 0) > 1) names.set(dir, label(dir, depth));
  }
  return names;
}

/** Git wraps a path in double quotes when it holds a quote, a backslash or a control character. */
export function unquotePath(path: string): string {
  if (path.length < 2 || !path.startsWith('"') || !path.endsWith('"')) return path;
  return path.slice(1, -1).replace(/\\(.)/g, (_, char: string) => (char === "t" ? "\t" : char === "n" ? "\n" : char));
}

/** Numstat prints renames as `a/{old => new}/c` or `old => new`. Keep the new path. */
export function finalPath(path: string): string {
  const braced = path.replace(/\{[^{}]* => ([^{}]*)\}/g, "$1").replace(/\/\//g, "/");
  const arrow = braced.lastIndexOf(" => ");
  return arrow === -1 ? braced : braced.slice(arrow + 4);
}

/** Every non-merge commit on every ref except the stash and notes, committed on or after `since`. */
export async function readCommits(dir: string, name: string, since: string): Promise<RawCommit[]> {
  const text = await git(dir, [
    "log",
    "--exclude=refs/stash",
    "--exclude=refs/notes/*",
    "--all",
    "--no-merges",
    "--no-show-signature",
    `--since=${since}`,
    "--date=iso-strict",
    `--format=${LOG_FORMAT}`,
    "--numstat",
  ]);
  return parseLog(text, name);
}

/** Author date of the oldest root commit, or null for an empty repository. */
export async function readBirth(dir: string): Promise<string | null> {
  let text = "";
  try {
    text = await git(dir, [
      "log",
      "--exclude=refs/stash",
      "--exclude=refs/notes/*",
      "--all",
      "--max-parents=0",
      "--no-show-signature",
      "--date=iso-strict",
      "--format=%ad",
    ]);
  } catch {
    return null;
  }
  const dates = text.split("\n").filter(Boolean).sort();
  return dates[0] ?? null;
}
