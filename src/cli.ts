import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { analyze, dropCopies, type AnalyzeOptions } from "./analyze.ts";
import { dayOfYear, daysInYear } from "./dates.ts";
import { DEMO_EMAIL, demoHistory } from "./demo.ts";
import { discoverRepos, git, readBirth, readCommits, repoNames, type RawCommit } from "./git.ts";
import { renderPage } from "./render/page.ts";
import { plantingOrder, renderPoster } from "./render/ring.ts";
import { pageSlugs } from "./render/slug.ts";
import { type Language, stringsFor } from "./render/strings.ts";
import { readSessions, summarizeSessions } from "./sessions.ts";

const USAGE = `naite: draw a year of git history as the cross-section of a tree

Usage
  node src/cli.ts [options]

Options
  --year <yyyy>            Year to draw. Default: the current year.
  --root <dir>             Directory whose child repositories are read. Repeatable. Default: the current directory.
  --repo <dir>             One more repository to read. Repeatable.
  --author-email <email>   Author who counts as "mine". Repeatable. Default: git config user.email.
  --all-authors            Count every author.
  --name <text>            Name printed on the page. Default: git config user.name.
  --lang <ko|en>           Language of the page. Default: ko.
  --sessions <dir>         Claude Code transcript directory. Default: ~/.claude/projects.
  --no-sessions            Do not read Claude Code transcripts.
  --letter <file>          Plain-text letter printed at the end. Blank lines separate paragraphs.
  --out <dir>              Output directory. Default: ./out/<year>, or ./out/demo with --demo.
  --demo                   Draw an invented year instead of reading any repository.
  --help                   Print this text.

Output
  index.html   The page. One file, no network requests.
  trees/       One page for each repository, linked from the forest.
  ring.svg     The cross-section alone, sized for print.
  report.json  The aggregated numbers behind them.
`;

type Options = {
  year: number;
  roots: string[];
  repos: string[];
  authors: string[];
  allAuthors: boolean;
  name: string | null;
  language: Language;
  sessions: string | null;
  letter: string | null;
  out: string | null;
  demo: boolean;
};

function parseArgs(argv: string[]): Options | null {
  const options: Options = {
    year: new Date().getFullYear(),
    roots: [],
    repos: [],
    authors: [],
    allAuthors: false,
    name: null,
    language: "ko",
    sessions: join(homedir(), ".claude", "projects"),
    letter: null,
    out: null,
    demo: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] as string;
    const value = (): string => {
      const next = argv[++i];
      if (next === undefined) throw new Error(`${flag} needs a value.`);
      return next;
    };
    switch (flag) {
      case "--help":
      case "-h":
        return null;
      case "--year":
        options.year = Number(value());
        if (!Number.isInteger(options.year)) throw new Error("--year needs a four-digit year.");
        break;
      case "--root":
        options.roots.push(value());
        break;
      case "--repo":
        options.repos.push(value());
        break;
      case "--author-email":
        options.authors.push(value().toLowerCase());
        break;
      case "--all-authors":
        options.allAuthors = true;
        break;
      case "--name":
        options.name = value();
        break;
      case "--lang": {
        const language = value();
        if (language !== "ko" && language !== "en") throw new Error("--lang accepts ko or en.");
        options.language = language;
        break;
      }
      case "--sessions":
        options.sessions = value();
        break;
      case "--no-sessions":
        options.sessions = null;
        break;
      case "--letter":
        options.letter = value();
        break;
      case "--out":
        options.out = value();
        break;
      case "--demo":
        options.demo = true;
        break;
      default:
        throw new Error(`Unknown option ${flag}. Run with --help.`);
    }
  }
  if (options.roots.length === 0 && options.repos.length === 0) options.roots.push(process.cwd());
  return options;
}

async function gitConfig(key: string): Promise<string> {
  try {
    return (await git(process.cwd(), ["config", "--get", key])).trim();
  } catch {
    return "";
  }
}

function log(message: string): void {
  process.stderr.write(`${message}\n`);
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (!options) {
    process.stdout.write(USAGE);
    return;
  }
  const home = homedir();
  const strings = stringsFor(options.language);

  const now = new Date();
  const today = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  let raw: RawCommit[] = [];
  let births = new Map<string, string | null>();
  let dirs: string[] = [];
  let names = new Map<string, string>();
  let scanned = 0;
  let name = options.name ?? "";

  if (options.demo) {
    // An invented year. No repository and no transcript is read.
    const lastDay =
      today.year > options.year ? daysInYear(options.year) - 1 : dayOfYear(options.year, today.month, today.day);
    ({ raw, births } = demoHistory(options.year, Math.max(0, lastDay)));
    scanned = births.size;
    options.authors = [DEMO_EMAIL];
    options.allAuthors = false;
    options.sessions = null;
    name = options.name ?? "Demo";
    log(`Drawing an invented year with ${scanned} repositories.`);
  } else {
    if (!options.allAuthors && options.authors.length === 0) {
      const email = (await gitConfig("user.email")).toLowerCase();
      if (email) options.authors.push(email);
      else log("No author email is configured, so every author is counted.");
    }
    name = options.name ?? ((await gitConfig("user.name")) || "");

    dirs = discoverRepos(options.roots, options.repos);
    if (dirs.length === 0) throw new Error("No repository was found. Pass --root or --repo.");
    log(`Reading ${dirs.length} repositories.`);

    // One week of margin: --since filters on the committer date, the report on the author date.
    const since = `${options.year - 1}-12-24T00:00:00`;
    const skipped: string[] = [];
    names = repoNames(dirs, home);
    for (const dir of dirs) {
      const label = names.get(dir) as string;
      try {
        const commits = await readCommits(dir, label, since);
        for (const commit of commits) raw.push(commit);
        births.set(label, await readBirth(dir));
      } catch (error) {
        skipped.push(`${label}: ${(error as Error).message}`);
      }
    }
    for (const line of skipped) log(`Skipped ${line}`);
    scanned = dirs.length - skipped.length;
  }

  const analyzeOptions: AnalyzeOptions = {
    year: options.year,
    name,
    authors: options.allAuthors ? [] : options.authors,
    today,
    generatedAt: now.toISOString(),
    repositoriesScanned: scanned,
  };
  const report = analyze(raw, births, analyzeOptions);
  log(`${report.totals.commits} commits in ${report.totals.repos} repositories.`);
  if (report.totals.commits === 0) {
    throw new Error(`No commit by ${options.authors.join(", ") || "any author"} in ${options.year}.`);
  }

  if (options.sessions) {
    log("Reading Claude Code transcripts.");
    const sessions = await readSessions(
      options.sessions,
      { repos: dirs.map((dir) => ({ dir, name: names.get(dir) as string })), roots: options.roots, home },
      options.year,
      (done, total) => {
        if (done % 50 === 0 || done === total) log(`  ${done}/${total} transcripts`);
      },
    );
    report.sessions = summarizeSessions(sessions);
    if (report.sessions) log(`${report.sessions.sessions} sessions, ${report.sessions.prompts} prompts.`);
  }

  const letter = options.letter ? readFileSync(resolve(options.letter), "utf8") : null;
  const out = resolve(options.out ?? join("out", options.demo ? "demo" : String(options.year)));
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "report.json"), `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(join(out, "ring.svg"), renderPoster(report, strings));

  // One page for each repository. Its tree in the forest links to it.
  const order = plantingOrder(report.repos);
  const slugs = pageSlugs(order.map((repo) => repo.name));
  const links = new Map(order.map((repo) => [repo.name, `trees/${slugs.get(repo.name)}.html`]));
  // A commit that two repositories share belongs to the one that was read first, here as in the forest.
  const copies = dropCopies(raw);
  mkdirSync(join(out, "trees"), { recursive: true });
  order.forEach((repo, index) => {
    const neighbor = (other: (typeof order)[number] | undefined) =>
      other ? { name: other.name, href: `${slugs.get(other.name)}.html` } : null;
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
    const page = renderPage(own, strings, {
      letter: null,
      tree: {
        repo,
        back: "../index.html#forest",
        previous: neighbor(order[index - 1]),
        next: neighbor(order[index + 1]),
      },
    });
    writeFileSync(join(out, "trees", `${slugs.get(repo.name)}.html`), page);
  });
  writeFileSync(join(out, "index.html"), renderPage(report, strings, { letter, links }));
  log(`Wrote ${order.length} tree pages.`);
  log(`Wrote ${join(out, "index.html")}`);
}

main().catch((error: Error) => {
  process.stderr.write(`naite: ${error.message}\n`);
  process.exitCode = 1;
});
