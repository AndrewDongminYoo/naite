import { isGenerated, languageOf, parseSubject } from "./classify.ts";
import { dayFromIndex, dayOfYear, daysInYear, isoDate, parseWallClock, weekOfDay, weekdayIndex } from "./dates.ts";
import type { RawCommit } from "./git.ts";
import type { LanguageStat, Moment, Pair, RepoStat, Report } from "./report.ts";

export type AnalyzeOptions = {
  year: number;
  name: string;
  /** Lower-case author emails that count as "mine". An empty list accepts every author. */
  authors: string[];
  /** The day the report is generated, as local calendar fields. */
  today: { year: number; month: number; day: number };
  generatedAt: string;
  repositoriesScanned: number;
  /** First week to draw as a ring. The page of one repository passes that repository's `firstWeek`. */
  firstWeek?: number;
  /** Copies that the caller already removed from `raw`. They are added to the count the report states. */
  droppedCopies?: RawCommit[];
};

type Commit = {
  repo: string;
  author: string;
  subject: string;
  date: string;
  day: number;
  week: number;
  weekday: number;
  month: number;
  hour: number;
  minute: number;
  second: number;
  ins: number;
  del: number;
  files: number;
  languages: Map<string, { kind: string; ins: number; del: number }>;
};

function bump(map: Map<string, number>, key: string, by = 1): void {
  map.set(key, (map.get(key) ?? 0) + by);
}

/** Entries sorted by count, then by name so equal counts keep a stable order. */
export function ranked(map: Map<string, number>, limit = Infinity): Pair[] {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}

function matrix(rows: number, columns: number): number[][] {
  return Array.from({ length: rows }, () => new Array<number>(columns).fill(0));
}

function argmax(values: number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if ((values[i] as number) > (values[best] as number)) best = i;
  return best;
}

function argmin(values: number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if ((values[i] as number) < (values[best] as number)) best = i;
  return best;
}

/** Longest run of consecutive true values, as inclusive indexes. */
export function longestRun(flags: boolean[]): { start: number; end: number; length: number } | null {
  let best: { start: number; end: number; length: number } | null = null;
  let start = -1;
  for (let i = 0; i <= flags.length; i++) {
    if (i < flags.length && flags[i]) {
      if (start === -1) start = i;
      continue;
    }
    if (start !== -1) {
      const length = i - start;
      if (!best || length > best.length) best = { start, end: i - 1, length };
      start = -1;
    }
  }
  return best;
}

/** Start hour and total of the busiest run of `width` consecutive hours, wrapping past midnight. */
export function busiestWindow(byHour: number[], width: number): { start: number; total: number } {
  let best = { start: 0, total: -1 };
  for (let start = 0; start < 24; start++) {
    let total = 0;
    for (let offset = 0; offset < width; offset++) total += byHour[(start + offset) % 24] as number;
    if (total > best.total) best = { start, total };
  }
  return best;
}

function moment(commit: Commit): Moment {
  const time = `${String(commit.hour).padStart(2, "0")}:${String(commit.minute).padStart(2, "0")}`;
  return { date: commit.date, time, repo: commit.repo, subject: commit.subject };
}

/**
 * Split commits into the ones to count and their copies.
 * A hash repeats when two clones share history. A rebase or cherry-pick keeps the author,
 * the author date and the subject, so that triple marks a copy inside one repository.
 */
export function dropCopies(raw: RawCommit[]): { kept: RawCommit[]; dropped: RawCommit[] } {
  const hashes = new Set<string>();
  const copies = new Set<string>();
  const kept: RawCommit[] = [];
  const dropped: RawCommit[] = [];
  for (const entry of raw) {
    const key = `${entry.repo}\u0000${entry.email}\u0000${entry.when}\u0000${entry.subject}`;
    const copy = hashes.has(entry.hash) || copies.has(key);
    // Both marks are recorded even for a dropped copy, so a later clone of either one is caught too.
    hashes.add(entry.hash);
    copies.add(key);
    (copy ? dropped : kept).push(entry);
  }
  return { kept, dropped };
}

/** Day index of a commit inside the year and up to `lastDay`, or null when it falls outside. */
function dayInYear(when: string, year: number, lastDay: number): number | null {
  const clock = parseWallClock(when);
  if (!clock || clock.year !== year) return null;
  const day = dayOfYear(clock.year, clock.month, clock.day);
  return day > lastDay ? null : day;
}

/** Keep the commits of one year, with their lines counted. */
function normalize(raw: RawCommit[], year: number, lastDay: number): Commit[] {
  const commits: Commit[] = [];
  for (const entry of raw) {
    const clock = parseWallClock(entry.when);
    const day = dayInYear(entry.when, year, lastDay);
    if (!clock || day === null) continue;

    let ins = 0;
    let del = 0;
    const languages = new Map<string, { kind: string; ins: number; del: number }>();
    for (const change of entry.changes) {
      if (change.binary || isGenerated(change.path)) continue;
      ins += change.ins;
      del += change.del;
      const language = languageOf(change.path);
      if (!language) continue;
      const slot = languages.get(language.name) ?? { kind: language.kind, ins: 0, del: 0 };
      slot.ins += change.ins;
      slot.del += change.del;
      languages.set(language.name, slot);
    }
    commits.push({
      repo: entry.repo,
      author: entry.email,
      subject: entry.subject,
      date: isoDate(clock.year, clock.month, clock.day),
      day,
      week: weekOfDay(day),
      weekday: weekdayIndex(clock.year, clock.month, clock.day),
      month: clock.month,
      hour: clock.hour,
      minute: clock.minute,
      second: clock.second,
      ins,
      del,
      files: entry.changes.length,
      languages,
    });
  }
  return commits;
}

export function analyze(raw: RawCommit[], births: Map<string, string | null>, options: AnalyzeOptions): Report {
  const { year } = options;
  const totalDays = daysInYear(year);
  if (options.today.year < year) throw new Error(`The year ${year} has not started yet.`);
  const lastDay = options.today.year > year ? totalDays - 1 : dayOfYear(year, options.today.month, options.today.day);
  const weekCount = weekOfDay(lastDay) + 1;

  const copies = dropCopies(raw);
  const all = normalize(copies.kept, year, lastDay);
  const dropped = [...copies.dropped, ...(options.droppedCopies ?? [])].filter(
    (entry) => dayInYear(entry.when, year, lastDay) !== null,
  ).length;
  const authors = new Set(options.authors.map((email) => email.toLowerCase()));
  const mine: Commit[] = [];
  const others = new Map<string, number>();
  const otherNames = new Map<string, string>();
  for (const entry of raw) otherNames.set(entry.email, entry.author);
  for (const commit of all) {
    if (authors.size === 0 || authors.has(commit.author)) mine.push(commit);
    else bump(others, otherNames.get(commit.author) ?? commit.author);
  }
  mine.sort((a, b) => a.day - b.day || a.hour - b.hour || a.minute - b.minute || a.second - b.second);

  const byHour = new Array<number>(24).fill(0);
  const byWeekday = new Array<number>(7).fill(0);
  const weekdayHour = matrix(7, 24);
  const byDay = new Array<number>(totalDays).fill(0);
  const monthTotals = Array.from({ length: 12 }, () => ({ commits: 0, ins: 0, del: 0 }));
  const monthRepos = Array.from({ length: 12 }, () => new Map<string, number>());
  const weekHour = matrix(weekCount, 24);
  const monthHour = matrix(12, 24);
  const weekRepos = Array.from({ length: weekCount }, () => new Map<string, number>());
  const types = new Map<string, number>();
  const scopes = new Map<string, number>();
  const emojis = new Map<string, number>();
  const languages = new Map<string, LanguageStat>();
  let conventional = 0;
  let ins = 0;
  let del = 0;
  let filesTouched = 0;
  let smallHours = 0;

  type RepoWork = {
    commits: number;
    ins: number;
    del: number;
    first: string;
    last: string;
    days: Set<number>;
    hours: number[];
    /** Commits per week and hour, keyed by `week * 24 + hour`. */
    cells: Map<string, number>;
    languages: Map<string, { kind: string; ins: number }>;
    types: Map<string, number>;
    firstWeek: number;
  };
  const repos = new Map<string, RepoWork>();

  for (const commit of mine) {
    (byHour[commit.hour] as number)++;
    (byWeekday[commit.weekday] as number)++;
    ((weekdayHour[commit.weekday] as number[])[commit.hour] as number)++;
    (byDay[commit.day] as number)++;
    ((weekHour[commit.week] as number[])[commit.hour] as number)++;
    ((monthHour[commit.month - 1] as number[])[commit.hour] as number)++;
    bump(weekRepos[commit.week] as Map<string, number>, commit.repo);
    const month = monthTotals[commit.month - 1] as { commits: number; ins: number; del: number };
    bump(monthRepos[commit.month - 1] as Map<string, number>, commit.repo);
    month.commits++;
    month.ins += commit.ins;
    month.del += commit.del;
    ins += commit.ins;
    del += commit.del;
    filesTouched += commit.files;

    if (commit.hour < 6) smallHours++;

    const info = parseSubject(commit.subject);
    if (info.type) {
      conventional++;
      bump(types, info.type);
      if (info.scope) bump(scopes, info.scope);
    }
    for (const emoji of info.emojis) bump(emojis, emoji);

    for (const [name, lines] of commit.languages) {
      const slot = languages.get(name) ?? { name, kind: lines.kind, ins: 0, del: 0 };
      slot.ins += lines.ins;
      slot.del += lines.del;
      languages.set(name, slot);
    }

    let repo = repos.get(commit.repo);
    if (!repo) {
      repo = {
        commits: 0,
        ins: 0,
        del: 0,
        first: commit.date,
        last: commit.date,
        days: new Set(),
        hours: new Array<number>(24).fill(0),
        cells: new Map(),
        languages: new Map(),
        types: new Map(),
        firstWeek: commit.week,
      };
      repos.set(commit.repo, repo);
    }
    repo.commits++;
    repo.ins += commit.ins;
    repo.del += commit.del;
    if (commit.date < repo.first) repo.first = commit.date;
    if (commit.date > repo.last) repo.last = commit.date;
    repo.firstWeek = Math.min(repo.firstWeek, commit.week);
    repo.days.add(commit.day);
    (repo.hours[commit.hour] as number)++;
    bump(repo.cells, String(commit.week * 24 + commit.hour));
    if (info.type) bump(repo.types, info.type);
    for (const [name, lines] of commit.languages) {
      const slot = repo.languages.get(name) ?? { kind: lines.kind, ins: 0 };
      slot.ins += lines.ins;
      repo.languages.set(name, slot);
    }
  }

  const repoStats: RepoStat[] = [...repos.entries()].map(([name, repo]) => {
    const born = births.get(name) ?? null;
    const bornDay = born ? born.slice(0, 10) : null;
    const bornThisYear = bornDay ? Number(bornDay.slice(0, 4)) === year : false;
    // A tree planted this year starts its rings at the week it was planted, even when the first
    // counted commit came later. An older tree has a ring for every week of the year.
    const plantedWeek =
      bornThisYear && bornDay
        ? weekOfDay(dayOfYear(year, Number(bornDay.slice(5, 7)), Number(bornDay.slice(8, 10))))
        : 0;
    const code = [...repo.languages.entries()].filter(([, lines]) => lines.kind === "code");
    const pool = code.length > 0 ? code : [...repo.languages.entries()];
    pool.sort((a, b) => b[1].ins - a[1].ins);
    return {
      name,
      commits: repo.commits,
      ins: repo.ins,
      del: repo.del,
      first: repo.first,
      last: repo.last,
      born: bornDay,
      bornThisYear,
      activeDays: repo.days.size,
      peakHour: argmax(repo.hours),
      windowStart: busiestWindow(repo.hours, 3).start,
      topLanguage: pool[0]?.[0] ?? null,
      topType: ranked(repo.types, 1)[0]?.[0] ?? null,
      firstWeek: bornThisYear ? Math.min(plantedWeek, repo.firstWeek) : 0,
      cells: [...repo.cells.entries()]
        .map(([key, count]): [number, number, number] => [Math.floor(Number(key) / 24), Number(key) % 24, count])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    };
  });
  repoStats.sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));

  const byMonth = monthTotals.map((totals, index) => ({
    ...totals,
    top: ranked(monthRepos[index] as Map<string, number>, 3),
    planted: repoStats
      .filter((repo) => repo.bornThisYear && repo.born !== null && Number(repo.born.slice(5, 7)) === index + 1)
      .sort((a, b) => (a.born as string).localeCompare(b.born as string) || a.name.localeCompare(b.name))
      .map((repo) => repo.name),
  }));

  const total = mine.length;
  const window = busiestWindow(byHour, 3);
  const run = longestRun(byDay.slice(0, lastDay + 1).map((count) => count > 0));
  const busiestIndex = total > 0 ? argmax(byDay) : -1;
  const busiestCommits = mine.filter((commit) => commit.day === busiestIndex);
  const busiestRepos = new Map<string, number>();
  for (const commit of busiestCommits) bump(busiestRepos, commit.repo);

  const weeks = Array.from({ length: weekCount }, (_, week) => {
    const start = dayFromIndex(year, week * 7).iso;
    const end = dayFromIndex(year, Math.min(week * 7 + 6, totalDays - 1)).iso;
    const commits = (weekHour[week] as number[]).reduce((sum, value) => sum + value, 0);
    return { start, end, commits, top: ranked(weekRepos[week] as Map<string, number>, 3) };
  });

  return {
    meta: {
      year,
      name: options.name,
      generatedAt: options.generatedAt,
      generatedOn: isoDate(options.today.year, options.today.month, options.today.day),
      lastDay,
      daysInYear: totalDays,
      weeks: weekCount,
      firstWeek: Math.min(Math.max(0, options.firstWeek ?? 0), weekCount - 1),
      repositoriesScanned: options.repositoriesScanned,
      authors: [...authors].sort(),
      rawCommits: raw.length,
      duplicatesDropped: dropped,
    },
    totals: {
      commits: total,
      activeDays: byDay.filter((count) => count > 0).length,
      repos: repoStats.length,
      bornRepos: repoStats.filter((repo) => repo.bornThisYear).length,
      ins,
      del,
      filesTouched,
      otherCommits: all.length - total,
    },
    byHour,
    byWeekday,
    weekdayHour,
    byDay,
    byMonth,
    weekHour,
    monthHour,
    weeks,
    rhythm: {
      windowStart: window.start,
      windowShare: total > 0 ? window.total / total : 0,
      peakHour: argmax(byHour),
      quietHour: argmin(byHour),
      smallHours,
      weekendShare: total > 0 ? ((byWeekday[5] as number) + (byWeekday[6] as number)) / total : 0,
    },
    firstCommit: mine[0] ? moment(mine[0]) : null,
    lastCommit: mine.length > 0 ? moment(mine[mine.length - 1] as Commit) : null,
    busiestDay:
      busiestIndex >= 0
        ? {
            date: dayFromIndex(year, busiestIndex).iso,
            commits: byDay[busiestIndex] as number,
            repos: ranked(busiestRepos, 4),
            subjects: [...new Set(busiestCommits.map((commit) => commit.subject))].slice(0, 6),
          }
        : null,
    streak: run
      ? { days: run.length, start: dayFromIndex(year, run.start).iso, end: dayFromIndex(year, run.end).iso }
      : null,
    types: ranked(types, 12),
    conventionalShare: total > 0 ? conventional / total : 0,
    scopes: ranked(scopes, 12),
    emojis: ranked(emojis, 10),
    languages: [...languages.values()].sort((a, b) => b.ins - a.ins).slice(0, 14),
    repos: repoStats,
    others: ranked(others, 8),
    sessions: null,
  };
}
