import { dayFromIndex } from "./dates.ts";
import type { FileChange, RawCommit } from "./git.ts";

/** Author of every invented commit. */
export const DEMO_EMAIL = "demo@example.com";

/** A small deterministic generator, so the demo draws the same forest on every run. */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Plan = {
  name: string;
  /** Day of the year the repository starts, or the year it started when that was earlier. */
  born: { day: number } | { year: number };
  /** Commits in a full week. */
  perWeek: number;
  /** Working hours as [center, spread, weight]. */
  hours: [center: number, spread: number, weight: number][];
  extension: string;
};

const PLANS: Plan[] = [
  {
    name: "almanac",
    born: { year: 2023 },
    perWeek: 13,
    hours: [
      [10.5, 1.8, 3],
      [15, 1.6, 2],
    ],
    extension: "ts",
  },
  { name: "field-notes", born: { year: 2024 }, perWeek: 7, hours: [[21.5, 1.4, 1]], extension: "md" },
  {
    name: "orchard",
    born: { day: 38 },
    perWeek: 28,
    hours: [
      [10, 1.6, 3],
      [14.5, 1.8, 2],
    ],
    extension: "dart",
  },
  {
    name: "lantern",
    born: { day: 96 },
    perWeek: 20,
    hours: [
      [23, 1.7, 4],
      [16, 2, 1],
    ],
    extension: "swift",
  },
  { name: "tidepool", born: { day: 151 }, perWeek: 16, hours: [[16, 1.9, 1]], extension: "py" },
  {
    name: "paper-kite",
    born: { day: 199 },
    perWeek: 38,
    hours: [
      [11, 1.7, 3],
      [20, 1.5, 2],
    ],
    extension: "ts",
  },
  { name: "kiln", born: { day: 247 }, perWeek: 24, hours: [[8.5, 1.3, 1]], extension: "rs" },
  { name: "moss", born: { day: 301 }, perWeek: 11, hours: [[22, 1.9, 1]], extension: "kt" },
  { name: "sapling", born: { day: 351 }, perWeek: 9, hours: [[13, 2.4, 1]], extension: "go" },
];

const TYPES: [type: string, weight: number][] = [
  ["feat", 30],
  ["fix", 28],
  ["docs", 16],
  ["chore", 10],
  ["test", 8],
  ["refactor", 6],
  ["ci", 2],
];
const SCOPES = ["ui", "core", "sync", "store", "cli", "api", "build"];
const VERBS = ["add", "tighten", "rename", "split", "cache", "guard", "draw", "measure", "retry", "document"];
const NOUNS = ["settings", "parser", "timeline", "session", "palette", "index", "queue", "export", "legend", "seed"];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * An invented year of history for `--demo`: nine repositories with different ages and working hours.
 * Nothing is read from disk. The same `year` and `lastDay` always give the same commits.
 */
export function demoHistory(year: number, lastDay: number): { raw: RawCommit[]; births: Map<string, string | null> } {
  const random = generator(year * 7919 + 17);
  const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)] as T;
  const weighted = <T>(items: [T, number][]): T => {
    const total = items.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = random() * total;
    for (const [item, weight] of items) {
      roll -= weight;
      if (roll < 0) return item;
    }
    return (items[items.length - 1] as [T, number])[0];
  };
  // Two uniform draws make one draw from a bell curve.
  const bell = (): number => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  const raw: RawCommit[] = [];
  const births = new Map<string, string | null>();
  let serial = 0;
  for (const plan of PLANS) {
    const start = "day" in plan.born ? plan.born.day : 0;
    if (start > lastDay) continue;
    births.set(
      plan.name,
      "day" in plan.born ? `${dayFromIndex(year, start).iso}T09:00:00+09:00` : `${plan.born.year}-03-01T09:00:00+09:00`,
    );
    for (let day = start; day <= lastDay; day++) {
      const date = dayFromIndex(year, day);
      // A repository starts slowly, some days are quiet, and a few are loud.
      const age = Math.min(1, (day - start + 4) / 28);
      const quiet = random() < 0.22;
      const expected = quiet ? 0 : (plan.perWeek / 7) * age * (0.35 + 1.5 * random());
      const count = Math.floor(expected + random());
      for (let n = 0; n < count; n++) {
        const [center, spread] = weighted(
          plan.hours.map((hours): [[number, number], number] => [[hours[0], hours[1]], hours[2]]),
        );
        const clock = (((center + spread * bell()) % 24) + 24) % 24;
        const type = weighted(TYPES);
        const noun = pick(NOUNS);
        const files = 1 + Math.floor(random() * 3);
        const changes: FileChange[] = [];
        for (let f = 0; f < files; f++) {
          const path = type === "docs" ? `docs/${pick(NOUNS)}.md` : `src/${pick(NOUNS)}.${plan.extension}`;
          changes.push({ path, ins: 4 + Math.floor(random() * 110), del: Math.floor(random() * 36), binary: false });
        }
        raw.push({
          repo: plan.name,
          hash: `demo-${serial++}`,
          email: DEMO_EMAIL,
          author: "Demo",
          when: `${date.iso}T${pad(Math.floor(clock))}:${pad(Math.floor((clock % 1) * 60))}:${pad(Math.floor(random() * 60))}+09:00`,
          subject: `${type}(${pick(SCOPES)}): ${pick(VERBS)} the ${noun}`,
          changes,
        });
      }
    }
  }
  return { raw, births };
}
