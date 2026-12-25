/** The serializable result of one run. The renderer reads nothing else. */

export type Pair = [name: string, count: number];

export type Moment = { date: string; time: string; repo: string; subject: string };

export type RepoStat = {
  name: string;
  commits: number;
  ins: number;
  del: number;
  /** First and last commit days inside the year. */
  first: string;
  last: string;
  /** Day of the oldest root commit in any year, or null when it is unknown. */
  born: string | null;
  bornThisYear: boolean;
  activeDays: number;
  peakHour: number;
  /** Start hour of this repository's busiest three-hour window. */
  windowStart: number;
  topLanguage: string | null;
  topType: string | null;
  /** First week drawn as a ring: the week it was planted when that was this year, otherwise 0. */
  firstWeek: number;
  /** Sparse week by hour counts: [week, hour, commits]. */
  cells: [week: number, hour: number, commits: number][];
};

export type WeekStat = { start: string; end: string; commits: number; top: Pair[] };

export type MonthStat = {
  commits: number;
  ins: number;
  del: number;
  /** The repositories with the most commits that month. */
  top: Pair[];
  /** Repositories planted that month, in the order they were planted. */
  planted: string[];
};

export type LanguageStat = { name: string; kind: string; ins: number; del: number };

export type SessionReport = {
  from: string;
  to: string;
  sessions: number;
  prompts: number;
  commands: number;
  assistantMessages: number;
  toolCalls: number;
  subagents: number;
  outputTokens: number;
  /** Hours in which a session was producing events, gaps over five minutes excluded. */
  activeHours: number;
  activeDays: number;
  byHour: number[];
  byDay: Record<string, number>;
  /** Every tool, most used first. The page shows the first ten. */
  tools: Pair[];
  skills: Pair[];
  agents: Pair[];
  models: Pair[];
  projects: { name: string; sessions: number; prompts: number }[];
  busiestDay: { date: string; prompts: number; sessions: number } | null;
  /** The most sessions that were working at the same moment, and when that first happened. */
  peak: { sessions: number; date: string; time: string } | null;
  longest: { project: string; date: string; prompts: number; hours: number } | null;
};

export type Report = {
  meta: {
    year: number;
    name: string;
    generatedAt: string;
    /** Local calendar day the report was generated on. It differs from the last day for a past year. */
    generatedOn: string;
    /** Zero-based index of the last day the report covers. */
    lastDay: number;
    daysInYear: number;
    weeks: number;
    /** First week that is drawn as a ring. It is above 0 only for a repository planted during the year. */
    firstWeek: number;
    repositoriesScanned: number;
    authors: string[];
    rawCommits: number;
    duplicatesDropped: number;
  };
  totals: {
    commits: number;
    activeDays: number;
    repos: number;
    bornRepos: number;
    ins: number;
    del: number;
    filesTouched: number;
    otherCommits: number;
  };
  byHour: number[];
  byWeekday: number[];
  weekdayHour: number[][];
  byDay: number[];
  byMonth: MonthStat[];
  weekHour: number[][];
  /** Twelve rows of twenty-four hourly counts. */
  monthHour: number[][];
  weeks: WeekStat[];
  rhythm: {
    /** Start hour of the busiest three-hour window and its share of all commits. */
    windowStart: number;
    windowShare: number;
    peakHour: number;
    quietHour: number;
    /** Commits between midnight and six in the morning. */
    smallHours: number;
    weekendShare: number;
  };
  firstCommit: Moment | null;
  lastCommit: Moment | null;
  busiestDay: { date: string; commits: number; repos: Pair[]; subjects: string[] } | null;
  streak: { days: number; start: string; end: string } | null;
  /** Every commit type, most used first. The page shows the first twelve. */
  types: Pair[];
  conventionalShare: number;
  scopes: Pair[];
  emojis: Pair[];
  languages: LanguageStat[];
  repos: RepoStat[];
  others: Pair[];
  sessions: SessionReport | null;
};
