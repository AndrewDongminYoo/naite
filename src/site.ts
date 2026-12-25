import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { analyze, dropCopies, type AnalyzeOptions } from "./analyze.ts";
import type { RawCommit } from "./git.ts";
import { aliasesFor, redact } from "./redact.ts";
import { renderPage } from "./render/page.ts";
import { plantingOrder, renderPoster } from "./render/ring.ts";
import { pageSlugs } from "./render/slug.ts";
import type { Strings } from "./render/strings.ts";
import type { RepoStat, Report } from "./report.ts";

export type SiteInput = {
  raw: RawCommit[];
  births: Map<string, string | null>;
  /** The report of every repository, with the sessions already attached. */
  report: Report;
  analyzeOptions: AnalyzeOptions;
  strings: Strings;
  letter: string | null;
  /** Replace repository names and remove commit text, so that the output can be published. */
  redact: boolean;
};

/**
 * Every file of one run, by its path inside the output directory.
 * Nothing is written here, so the whole output can be checked before it reaches the disk.
 */
export function buildSite(input: SiteInput): Map<string, string> {
  const { raw, births, analyzeOptions, strings } = input;
  const aliases = input.redact ? aliasesFor(input.report) : null;
  const shown = aliases ? redact(input.report, aliases) : input.report;
  const files = new Map<string, string>();
  files.set("report.json", `${JSON.stringify(shown, null, 1)}\n`);
  files.set("ring.svg", renderPoster(shown, strings));

  // One page for each repository. Its tree in the forest links to it.
  const order = plantingOrder(input.report.repos);
  const display = (repo: RepoStat): string => aliases?.get(repo.name) ?? repo.name;
  const shownRepos = new Map(shown.repos.map((repo) => [repo.name, repo]));
  const slugs = pageSlugs(order.map(display));
  const links = new Map(order.map((repo) => [display(repo), `trees/${slugs.get(display(repo))}.html`]));
  // A commit that two repositories share belongs to the one that was read first, here as in the forest.
  const copies = dropCopies(raw);
  order.forEach((repo, index) => {
    const neighbor = (other: RepoStat | undefined) =>
      other ? { name: display(other), href: `${slugs.get(display(other))}.html` } : null;
    const own = analyze(
      copies.kept.filter((commit) => commit.repo === repo.name),
      births,
      {
        ...analyzeOptions,
        repositoriesScanned: 1,
        firstWeek: repo.firstWeek,
        droppedCopies: copies.dropped.filter((commit) => commit.repo === repo.name),
      },
    );
    const page = renderPage(aliases ? redact(own, aliases) : own, strings, {
      letter: null,
      tree: {
        repo: shownRepos.get(display(repo)) ?? repo,
        back: "../index.html#forest",
        previous: neighbor(order[index - 1]),
        next: neighbor(order[index + 1]),
      },
    });
    files.set(`trees/${slugs.get(display(repo))}.html`, page);
  });
  files.set("index.html", renderPage(shown, strings, { letter: input.letter, links }));
  return files;
}

/**
 * Files under `dir` that are not in `expected`, as paths relative to `dir` with forward slashes.
 * A redacted run checks this before it writes: a page left by an earlier plain run would be published
 * beside the redacted ones, under the real name of its repository.
 */
export function unexpectedFiles(dir: string, expected: Iterable<string>): string[] {
  const known = new Set(expected);
  let entries;
  try {
    entries = readdirSync(dir, { recursive: true, withFileTypes: true });
  } catch {
    // The directory does not exist yet, so it holds nothing.
    return [];
  }
  return entries
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter((path) => !known.has(path))
    .sort();
}
