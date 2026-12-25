import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  discoverRepos,
  finalPath,
  gitArguments,
  gitEnvironment,
  isRepository,
  parseLog,
  repoName,
  repoNames,
  unquotePath,
} from "../src/git.ts";

const RS = "\x1e";
const US = "\x1f";

test("a log record becomes one commit with its changed files", () => {
  const text = [
    `${RS}abc123${US}Me@Example.com${US}Me${US}2026-03-02T10:15:00+09:00${US}feat(ring): draw the bark`,
    "",
    "12\t3\tsrc/rings.ts",
    "-\t-\tassets/logo.png",
    "5\t0\tsrc/{old => new}/name.ts",
    `${RS}def456${US}bot@example.com${US}bot${US}2026-03-03T01:00:00+00:00${US}chore: bump`,
    "",
  ].join("\n");
  const commits = parseLog(text, "alpha");
  assert.equal(commits.length, 2);
  const first = commits[0];
  assert.ok(first);
  assert.equal(first.repo, "alpha");
  assert.equal(first.hash, "abc123");
  assert.equal(first.email, "me@example.com");
  assert.equal(first.when, "2026-03-02T10:15:00+09:00");
  assert.equal(first.subject, "feat(ring): draw the bark");
  assert.deepEqual(first.changes, [
    { path: "src/rings.ts", ins: 12, del: 3, binary: false },
    { path: "assets/logo.png", ins: 0, del: 0, binary: true },
    { path: "src/new/name.ts", ins: 5, del: 0, binary: false },
  ]);
  assert.deepEqual(commits[1]?.changes, []);
});

test("a subject that holds the field separator is kept whole", () => {
  const text = `${RS}abc${US}me@example.com${US}Me${US}2026-01-01T00:00:00+09:00${US}fix: a${US}b\n`;
  assert.equal(parseLog(text, "alpha")[0]?.subject, `fix: a${US}b`);
});

test("rename notation resolves to the new path", () => {
  assert.equal(finalPath("src/{a => b}/c.ts"), "src/b/c.ts");
  assert.equal(finalPath("src/{ => lib}/c.ts"), "src/lib/c.ts");
  assert.equal(finalPath("src/{lib => }/c.ts"), "src/c.ts");
  assert.equal(finalPath("old.md => new.md"), "new.md");
  assert.equal(finalPath("plain/path.ts"), "plain/path.ts");
});

test("only a directory with its own .git directory is a repository", () => {
  const root = mkdtempSync(join(tmpdir(), "naite-git-"));
  mkdirSync(join(root, "real", ".git"), { recursive: true });
  mkdirSync(join(root, "plain"), { recursive: true });
  mkdirSync(join(root, "worktree"), { recursive: true });
  writeFileSync(join(root, "worktree", ".git"), "gitdir: elsewhere\n");
  assert.equal(isRepository(join(root, "real")), true);
  assert.equal(isRepository(join(root, "plain")), false);
  assert.equal(isRepository(join(root, "worktree")), false);
  assert.deepEqual(discoverRepos([root], [join(root, "plain"), join(root, "real")]), [join(root, "real")]);
});

test("a quoted path is read without its quotes", () => {
  assert.equal(unquotePath('"src/a\\"b.ts"'), 'src/a"b.ts');
  assert.equal(unquotePath('"dir\\\\name/file.dart"'), "dir\\name/file.dart");
  assert.equal(unquotePath("src/plain.ts"), "src/plain.ts");
  const text = `${RS}abc${US}me@example.com${US}Me${US}2026-01-01T00:00:00+09:00${US}fix: quoted\n\n3\t1\t"src/a\\"b.ts"\n`;
  assert.deepEqual(parseLog(text, "alpha")[0]?.changes, [{ path: 'src/a"b.ts', ins: 3, del: 1, binary: false }]);
  // A rename whose new name is quoted is resolved first, and then the quotes come off.
  const renamed = `${RS}abc${US}me@example.com${US}Me${US}2026-01-01T00:00:00+09:00${US}fix: renamed\n\n2\t0\ta.ts => "b\\"c.ts"\n`;
  assert.equal(parseLog(renamed, "alpha")[0]?.changes[0]?.path, 'b"c.ts');
});

test("two repositories with the same directory name get different names", () => {
  const names = repoNames(["/code/a/app", "/code/b/app", "/code/a/lib", "/home/me"], "/home/me");
  assert.equal(names.get("/code/a/app"), "a/app");
  assert.equal(names.get("/code/b/app"), "b/app");
  assert.equal(names.get("/code/a/lib"), "lib");
  assert.equal(names.get("/home/me"), "~");
  const deep = repoNames(["/x/team/app", "/y/team/app"], "/home/me");
  assert.equal(deep.get("/x/team/app"), "/x/team/app");
  assert.equal(deep.get("/y/team/app"), "/y/team/app");
});

test("every git call turns off the programs a repository's config could name", () => {
  const args = gitArguments("/code/alpha", ["log", "--all"]);
  const settings = args.filter((_, index) => args[index - 1] === "-c");
  for (const setting of [
    "core.fsmonitor=false",
    "core.hooksPath=/dev/null",
    "log.showSignature=false",
    "protocol.allow=never",
  ]) {
    assert.ok(settings.includes(setting), setting);
  }
  // The settings come before -C, and the command comes last.
  assert.deepEqual(args.slice(-4), ["-C", "/code/alpha", "log", "--all"]);
});

test("git may use no transport, and the one allowed name cannot be guessed", () => {
  const env = gitEnvironment();
  assert.match(env.GIT_ALLOW_PROTOCOL ?? "", /^deny-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.equal(env.GIT_NO_LAZY_FETCH, "1");
  assert.equal(env.GIT_OPTIONAL_LOCKS, "0");
  assert.equal(env.GIT_TERMINAL_PROMPT, "0");
});

test("the home directory is named with a tilde", () => {
  assert.equal(repoName("/Users/someone", "/Users/someone"), "~");
  assert.equal(repoName("/Users/someone/code/alpha", "/Users/someone"), "alpha");
});
