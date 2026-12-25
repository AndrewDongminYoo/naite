import { dayFromIndex, dayOfYear } from "../dates.ts";
import type { Pair, RepoStat, Report } from "../report.ts";
import { barList, calendarHeat, heatLegend, hourBars, monthBars, sharePair, weekdayHeat } from "./charts.ts";
import { CLIENT } from "./client.ts";
import {
  leansToNight,
  mainGeometry,
  renderCoreSample,
  renderForest,
  renderMonthShapes,
  renderRing,
  renderSeal,
} from "./ring.ts";
import type { Strings } from "./strings.ts";
import { STYLE } from "./style.ts";
import { cycleName, esc, theme } from "./svg.ts";

/** What a page about one repository needs beyond that repository's own report. */
export type TreeContext = {
  /** The repository's entry in the report of all repositories. */
  repo: RepoStat;
  /** Link back to the forest on the main page. */
  back: string;
  previous: { name: string; href: string } | null;
  next: { name: string; href: string } | null;
};

export type PageOptions = {
  letter: string | null;
  /** Page of each repository, by name. The forest links its trees to them. */
  links?: Map<string, string>;
  /** Set when the page is about one repository. The forest, the sessions and the letter are left out. */
  tree?: TreeContext;
};

const LEGEND_ICONS = [
  // A dial with a mark at the top: one turn is one day.
  `<svg viewBox="0 0 22 22"><circle cx="11" cy="11" r="8" fill="none" stroke="${theme.inkSoft}" stroke-width="1.3"/><line x1="11" y1="1" x2="11" y2="5" stroke="${theme.seal}" stroke-width="1.6"/><path d="M11 11L15.5 8" stroke="${theme.inkSoft}" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  // Concentric rings: one ring is one week.
  `<svg viewBox="0 0 22 22"><circle cx="11" cy="11" r="9" fill="none" stroke="${theme.inkSoft}" stroke-width="1.3"/><circle cx="11" cy="11" r="5.6" fill="none" stroke="${theme.inkSoft}" stroke-width="1.1"/><circle cx="11" cy="11" r="2.3" fill="none" stroke="${theme.inkSoft}" stroke-width="1"/></svg>`,
  // An off-center section: rings thicken toward the busy hours.
  `<svg viewBox="0 0 22 22"><path d="M11 2.5c5 0 9 3.3 9 8.2 0 5.6-4.4 9.3-9.6 8.8C6 19 2.6 16 2.6 11.6 2.6 6.4 6.2 2.5 11 2.5Z" fill="none" stroke="${theme.inkSoft}" stroke-width="1.3"/><circle cx="9" cy="9.4" r="2.2" fill="none" stroke="${theme.inkSoft}" stroke-width="1"/></svg>`,
];

function tile(value: string, label: string, note: string, unit = ""): string {
  // A compact number such as 439만 or 4.4M carries its own unit. It is set smaller than the digits.
  const match = /^([\d.,]+)(\D+)$/.exec(value);
  const number = match ? (match[1] as string) : value;
  const suffix = unit || (match ? (match[2] as string) : "");
  // A date is wider than a count, so anything that is not a plain number is set smaller.
  return `<div class="tile"><div class="tile-num${/^[\d.,]+$/.test(number) ? "" : " long"}">${esc(number)}${suffix ? `<small>${esc(suffix)}</small>` : ""}</div><div class="tile-label">${esc(label)}</div><div class="tile-note">${esc(note)}</div></div>`;
}

function figure(title: string, body: string, note = "", wide = false): string {
  return `<figure class="fig${wide ? " wide" : ""}"><h3>${esc(title)}</h3>${body}${note ? `<p class="fig-note">${esc(note)}</p>` : ""}</figure>`;
}

function chips(pairs: Pair[], s: Strings, mono = false): string {
  return `<div class="chips">${pairs
    .map(
      ([name, count]) => `<span class="chip${mono ? " mono" : ""}">${esc(name)}<b>${esc(s.number(count))}</b></span>`,
    )
    .join("")}</div>`;
}

function repoTable(report: Report, s: Strings, links?: Map<string, string>): string {
  const head = s.forest.columns.map((column) => `<th>${esc(column)}</th>`).join("");
  const rows = report.repos
    .map((repo) => {
      const href = links?.get(repo.name);
      const name = href ? `<a href="${esc(href)}">${esc(repo.name)}</a>` : esc(repo.name);
      return `<tr><td>${name}</td><td>${esc(s.number(repo.commits))}</td><td>${esc(s.number(repo.ins))}</td><td>${esc(s.number(repo.del))}</td><td>${esc(s.number(repo.activeDays))}</td><td>${esc(s.date(repo.first))}</td><td>${esc(s.hourRange(repo.windowStart, 3))}</td><td>${esc(repo.topLanguage ?? "")}</td></tr>`;
    })
    .join("");
  return `<details><summary>${esc(s.forest.table)}</summary><div class="table-scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div></details>`;
}

/** The repository that is first by `score`. Ties go to the one that comes first in the report. */
function best(repos: RepoStat[], score: (repo: RepoStat) => number): RepoStat | null {
  let winner: RepoStat | null = null;
  for (const repo of repos) if (!winner || score(repo) > score(winner)) winner = repo;
  return winner;
}

/** Five trees that stand out: the largest, the steadiest, the fastest growing, the oldest and the youngest. */
function forestRecords(report: Report, s: Strings, links?: Map<string, string>): string {
  const repos = report.repos;
  if (repos.length < 2) return "";
  const weeksAlive = (repo: RepoStat): number => Math.max(1, report.meta.weeks - repo.firstWeek);
  const dated = repos.filter((repo) => repo.born !== null);
  const largest = best(repos, (repo) => repo.commits);
  const steadiest = best(repos, (repo) => repo.activeDays);
  const fastest = best(repos, (repo) => repo.commits / weeksAlive(repo));
  // A date in ISO form sorts as text, so the day number of the birth serves as the score.
  const dayNumber = (repo: RepoStat): number => Date.parse(`${repo.born}T00:00:00Z`) / 86_400_000;
  const oldest = best(dated, (repo) => -dayNumber(repo));
  const youngest = best(dated, dayNumber);
  const card = (label: string, repo: RepoStat | null, note: string): string => {
    if (!repo) return "";
    const href = links?.get(repo.name);
    const name = href
      ? `<a class="record-name" href="${esc(href)}">${esc(repo.name)}</a>`
      : `<span class="record-name">${esc(repo.name)}</span>`;
    return `<div class="record"><h3>${esc(label)}</h3>${name}<span class="record-note">${esc(note)}</span></div>`;
  };
  const cards = [
    card(s.forest.largest, largest, largest ? s.forest.largestNote(s.number(largest.commits)) : ""),
    card(s.forest.steadiest, steadiest, steadiest ? s.forest.steadiestNote(s.number(steadiest.activeDays)) : ""),
    card(
      s.forest.fastest,
      fastest,
      fastest ? s.forest.fastestNote(s.number(fastest.commits / weeksAlive(fastest))) : "",
    ),
    card(s.forest.oldest, oldest, oldest?.born ? s.forest.plantedOn(s.fullDate(oldest.born)) : ""),
    card(s.forest.youngest, youngest, youngest?.born ? s.forest.plantedOn(s.fullDate(youngest.born)) : ""),
  ].join("");
  return `<div class="records" aria-label="${esc(s.forest.records)}">${cards}</div>`;
}

/**
 * Replace `{{name}}` placeholders in a letter with numbers from the report,
 * so that the letter stays true when the page is generated again.
 * `{{hours:21-24}}` is the number of commits made from 21:00 up to 24:00. An unknown name is left as it is.
 */
export function fillLetter(text: string, report: Report, s: Strings): string {
  const largest = report.repos[0];
  const topType = report.types[0];
  const values = new Map<string, string | undefined>(
    Object.entries({
      commits: s.number(report.totals.commits),
      repos: s.number(report.totals.repos),
      bornRepos: s.number(report.totals.bornRepos),
      activeDays: s.number(report.totals.activeDays),
      streakDays: report.streak ? s.number(report.streak.days) : undefined,
      topType: topType?.[0],
      topTypeCount: topType ? s.number(topType[1]) : undefined,
      largestRepo: largest?.name,
      largestRepoCommits: largest ? s.number(largest.commits) : undefined,
      sessions: report.sessions ? s.number(report.sessions.sessions) : undefined,
      prompts: report.sessions ? s.number(report.sessions.prompts) : undefined,
    }),
  );
  return text.replace(
    /\{\{\s*([A-Za-z]+)(?::(\d{1,2})-(\d{1,2}))?\s*\}\}/g,
    (whole, name: string, from?: string, to?: string) => {
      if (name === "hours" && from !== undefined && to !== undefined) {
        const start = Number(from);
        const end = Number(to);
        if (start >= end || end > 24) return whole;
        return s.number(report.byHour.slice(start, end).reduce((sum, value) => sum + value, 0));
      }
      return values.get(name) ?? whole;
    },
  );
}

/** Paragraphs split on blank lines. A short last paragraph is set as the signature. */
function letterBody(text: string): string {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return paragraphs
    .map((paragraph, index) => {
      const signature = index === paragraphs.length - 1 && paragraphs.length > 1 && paragraph.length <= 40;
      return `<p${signature ? ' class="sig"' : ""}>${esc(paragraph).replace(/&#10;/g, "<br>")}</p>`;
    })
    .join("");
}

export function renderPage(report: Report, s: Strings, options: PageOptions): string {
  const { meta, totals, rhythm } = report;
  const tree = options.tree;
  const geometry = mainGeometry(report);
  // Days the report covers. A tree planted during the year is measured from the day it was planted.
  const plantedOn = tree?.repo.bornThisYear && tree.repo.born ? tree.repo.born : null;
  const elapsed =
    meta.lastDay +
    1 -
    (plantedOn ? dayOfYear(meta.year, Number(plantedOn.slice(5, 7)), Number(plantedOn.slice(8, 10))) : 0);
  // The last day the report covers. For a past year this is December 31, not the day of the run.
  const today = dayFromIndex(meta.year, meta.lastDay).iso;
  const pastYear = Number(meta.generatedOn.slice(0, 4)) > meta.year;
  const widestHour = Math.round((geometry.widest * 24) / geometry.samples) % 24;
  // The span the page covers: from January 1, or from the day the tree was planted.
  const span = s.weekRange(plantedOn ?? dayFromIndex(meta.year, meta.firstWeek * 7).iso, today);
  const center = meta.firstWeek > 0 ? s.centerPlanted : s.centerJanuary;
  const bark = pastYear ? s.barkYearEnd : s.barkThisWeek;
  // The quietest three hours are named only when one window is quieter than every other.
  // A young tree has many empty windows, and naming the first of them would say nothing.
  const windowSums = Array.from({ length: 24 }, (_, start) =>
    [0, 1, 2].reduce((sum, offset) => sum + (report.byHour[(start + offset) % 24] as number), 0),
  );
  const quietest = Math.min(...windowSums);
  const quietWindow = windowSums.filter((sum) => sum === quietest).length === 1 ? windowSums.indexOf(quietest) : null;
  let sectionNumber = 0;
  const section = (title: string, lead: string, body: string, id = ""): string => {
    sectionNumber++;
    return `<section class="sec"${id ? ` id="${id}"` : ""}><div class="sec-head"><div><div class="sec-no">${String(sectionNumber).padStart(2, "0")}</div><h2>${esc(title)}</h2></div><p class="sec-lead">${esc(lead)}</p></div>${body}</section>`;
  };

  // The third tile: how many repositories on the main page, when it was planted on a tree page.
  let thirdTile = tile(s.number(totals.repos), s.tiles.repos, s.tiles.reposNote(s.number(totals.bornRepos)));
  if (tree) {
    const born = tree.repo.born;
    thirdTile =
      tree.repo.bornThisYear && born
        ? tile(s.date(born), s.tree.planted, s.tree.plantedNote(s.number(meta.weeks - meta.firstWeek)))
        : tile(born ? born.slice(0, 4) : "", s.tree.older, s.tree.olderNote);
  }

  const cover = `<header class="cover">
<div class="cover-text">
${tree ? `<a class="back" href="${esc(tree.back)}">← ${esc(s.tree.back)}</a>` : ""}
<div class="kicker">${renderSeal(meta.year, 44)}<span>${meta.year} · ${cycleName(meta.year)}</span></div>
<h1${tree ? ' class="tree-title"' : ""}>${esc(tree ? tree.repo.name : s.title(meta.year))}</h1>
<div class="byline">${esc([tree ? s.title(meta.year) : "", meta.name].filter(Boolean).join(" · "))}</div>
<p class="lead">${esc(tree ? s.tree.lead(s.number(totals.commits)) : s.lead(s.number(totals.commits)))}</p>
<div class="how">${esc(s.howToRead)}</div>
<ul class="legend">${s
    .legend(center, bark)
    .map((line, index) => `<li>${LEGEND_ICONS[index] ?? ""}<span>${esc(line)}</span></li>`)
    .join("")}</ul>
<p class="finding">${esc((tree ? s.tree.finding : s.finding)(s.hourRange(rhythm.windowStart, 3), s.percent(rhythm.windowShare)))}</p>
<div class="actions"><button type="button" id="regrow">${esc(s.regrow)}</button>${tree ? "" : `<a href="ring.svg">${esc(s.poster)}</a>`}</div>
</div>
<div class="ring-wrap">${renderRing(report, s, geometry)}<script>document.getElementById("ring").classList.add("grow")</script><div class="ring-key"><i></i>${esc(s.busiestKey(s.hourRange(rhythm.windowStart, 3), s.percent(rhythm.windowShare)))}</div><div id="grow-caption" class="grow-caption" data-span="${esc(span)}">${esc(span)}</div></div>
</header>
<div class="core"><h3>${esc(s.coreTitle)}</h3><div class="scroll-x">${renderCoreSample(report, s, geometry)}</div><p class="fig-note">${esc(s.coreNote(s.hour(widestHour), center))}</p></div>
<div class="tiles">
${tile(s.number(totals.commits), s.tiles.commits, span)}
${tile(s.number(totals.activeDays), s.tiles.activeDays, s.tiles.activeDaysNote(s.number(elapsed)))}
${thirdTile}
${report.streak ? tile(s.number(report.streak.days), s.tiles.streak, `${s.date(report.streak.start)} ~ ${s.date(report.streak.end)}`, s.tiles.streakUnit) : ""}
${tile(s.compact(totals.ins), s.tiles.lines, s.tiles.linesNote(s.compact(totals.del)))}
${tile(s.compact(totals.filesTouched), s.tiles.files, s.tiles.filesNote)}
</div>`;

  const day = section(
    s.day.title,
    s.day.lead(
      s.hourRange(rhythm.windowStart, 3),
      quietWindow === null ? null : s.hourRange(quietWindow, 3),
      s.number(rhythm.smallHours),
      s.percent(rhythm.weekendShare),
    ),
    `<div class="grid2">${figure(s.day.hours, hourBars(report, s))}${figure(s.day.weekdays, weekdayHeat(report, s) + heatLegend(s))}</div>${figure(s.day.months, renderMonthShapes(report, s), s.day.monthsNote, true)}`,
  );

  const streakOpen = report.streak?.end === meta.generatedOn;
  const yearLead = [
    (plantedOn ? s.tree.leadPlanted : s.year.lead)(s.number(elapsed), s.number(totals.activeDays)),
    report.streak
      ? s.year.streak(s.date(report.streak.start), s.date(report.streak.end), s.number(report.streak.days))
      : "",
    streakOpen ? s.year.streakOpen : "",
  ]
    .filter(Boolean)
    .join(" ");
  const notes: string[] = [];
  const subjectList = (subjects: string[]): string => {
    const items = subjects.filter(Boolean).map((subject) => `<li>${esc(subject)}</li>`);
    return items.length > 0 ? `<ul>${items.join("")}</ul>` : "";
  };
  if (report.busiestDay) {
    const repos = tree ? "" : report.busiestDay.repos.map(([name, count]) => `${name} ${s.number(count)}`).join(" · ");
    notes.push(
      `<div class="note"><h3>${esc(s.year.busiest)}</h3><p>${esc(s.year.busiestLead(s.date(report.busiestDay.date), s.number(report.busiestDay.commits)))}</p>${subjectList([repos, ...report.busiestDay.subjects])}</div>`,
    );
  }
  if (report.firstCommit) {
    const first = report.firstCommit;
    notes.push(
      `<div class="note"><h3>${esc(s.year.first)}</h3><p>${esc(s.year.firstLead(s.date(first.date), first.time, first.repo))}</p>${subjectList([first.subject])}</div>`,
    );
  }
  if (report.lastCommit) {
    const last = report.lastCommit;
    notes.push(
      `<div class="note"><h3>${esc(s.year.latest)}</h3><p>${esc(s.year.firstLead(s.date(last.date), last.time, last.repo))}</p>${subjectList([last.subject])}</div>`,
    );
  }
  // Month by month: how much, where, and which trees were planted. Only the forest has this table.
  let chronicle = "";
  if (!tree) {
    const lastMonth = dayFromIndex(meta.year, meta.lastDay).month;
    const named = (name: string): string => {
      const href = options.links?.get(name);
      return href ? `<a href="${esc(href)}">${esc(name)}</a>` : esc(name);
    };
    const rows = report.byMonth
      .slice(0, lastMonth)
      .map(
        (month, index) =>
          `<tr><td>${esc(s.month(index + 1))}</td><td>${esc(s.number(month.commits))}</td><td>${month.top.map(([name, count]) => `<span class="pair">${named(name)}<b>${esc(s.number(count))}</b></span>`).join(" ")}</td><td>${month.planted.map((name) => `<span class="pair">${named(name)}</span>`).join(", ")}</td></tr>`,
      )
      .join("");
    chronicle = `<figure class="fig wide"><h3>${esc(s.year.chronicle)}</h3><div class="table-scroll"><table class="chronicle"><thead><tr>${s.year.chronicleColumns.map((column) => `<th>${esc(column)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div></figure>`;
  }
  const year = section(
    s.year.title,
    yearLead,
    `<figure class="fig wide cal"><h3>${esc(s.year.calendar)}</h3><div class="scroll-x">${calendarHeat(report, s)}</div>${heatLegend(s)}</figure><div class="grid2">${figure(s.year.months, monthBars(report, s))}<div class="notes">${notes.join("")}</div></div>${chronicle}`,
  );

  let forest = "";
  if (!tree) {
    const night = report.repos.filter(leansToNight).length;
    const forestNotes = [
      s.forest.order,
      night > 0 ? s.forest.night(s.number(night)) : "",
      options.links ? s.forest.open : "",
    ].filter(Boolean);
    forest = section(
      s.forest.title,
      s.forest.lead(s.number(totals.repos), s.number(totals.bornRepos)),
      `${renderForest(report, s, options.links)}<p class="fig-note">${esc(forestNotes.join(" "))}</p>${forestRecords(report, s, options.links)}${repoTable(report, s, options.links)}`,
      "forest",
    );
  }

  const topType = report.types[0];
  const workFigures = [
    report.scopes.length > 0 ? figure(s.work.scopes, chips(report.scopes, s, true)) : "",
    report.emojis.length > 0 ? figure(s.work.emojis, chips(report.emojis, s)) : "",
  ].filter(Boolean);
  const work = section(
    s.work.title,
    topType ? s.work.lead(s.percent(report.conventionalShare), topType[0], s.number(topType[1])) : "",
    `<div class="grid2">${figure(
      s.work.types,
      barList(
        report.types.slice(0, 12).map(([name, count]) => ({
          label: name,
          value: count,
          display: s.number(count),
          tip: s.work.countTip(name, s.number(count)),
        })),
      ),
    )}${figure(
      s.work.languages,
      barList(
        report.languages.slice(0, 12).map((language) => ({
          label: language.name,
          value: language.ins,
          display: s.compact(language.ins),
          tip: s.work.lineTip(language.name, s.number(language.ins), s.number(language.del)),
        })),
      ),
      s.work.languagesNote,
    )}</div>${workFigures.length > 0 ? `<div class="grid2">${workFigures.join("")}</div>` : ""}`,
  );

  let claude = "";
  const sessions = report.sessions;
  if (sessions && !tree) {
    const prose = [
      sessions.busiestDay
        ? s.claude.busiest(
            s.date(sessions.busiestDay.date),
            s.number(sessions.busiestDay.prompts),
            s.number(sessions.busiestDay.sessions),
          )
        : "",
      sessions.peak && sessions.peak.sessions >= 2
        ? s.claude.peak(s.date(sessions.peak.date), sessions.peak.time, s.number(sessions.peak.sessions))
        : "",
      sessions.longest
        ? s.claude.longest(sessions.longest.project, s.date(sessions.longest.date), sessions.longest.hours.toFixed(1))
        : "",
    ].filter(Boolean);
    const lists = [
      sessions.skills.length > 0 ? figure(s.claude.skillList, chips(sessions.skills, s, true)) : "",
      sessions.agents.length > 0 ? figure(s.claude.agentList, chips(sessions.agents, s, true)) : "",
      sessions.models.length > 0 ? figure(s.claude.modelList, chips(sessions.models, s, true)) : "",
    ].filter(Boolean);
    claude = section(
      s.claude.title,
      s.claude.lead(s.date(sessions.from), s.date(sessions.to)),
      `<div class="tiles" style="margin-top:0">
${tile(s.number(sessions.sessions), s.claude.sessions, s.claude.sessionsNote(s.number(sessions.activeDays)))}
${tile(s.number(sessions.prompts), s.claude.prompts, s.claude.promptsNote(s.number(sessions.commands)))}
${tile(s.number(sessions.toolCalls), s.claude.tools, s.claude.toolsNote(s.number(sessions.assistantMessages)))}
${tile(s.number(sessions.subagents), s.claude.subagents, s.claude.subagentsNote)}
${tile(s.number(sessions.activeHours), s.claude.hours, s.claude.hoursNote, s.claude.hoursUnit)}
${tile(s.compact(sessions.outputTokens), s.claude.tokens, s.claude.tokensNote)}
</div>
<div class="prose">${prose.map((line) => `<p>${esc(line)}</p>`).join("")}</div>
<div class="grid2" style="margin-top:48px">${figure(s.claude.rhythm, sharePair(report, s), s.claude.rhythmNote)}${figure(
        s.claude.toolList,
        barList(
          sessions.tools.slice(0, 10).map(([name, count]) => ({
            label: name,
            value: count,
            display: s.number(count),
            tip: s.claude.callTip(name, s.number(count)),
          })),
          { color: theme.indigo },
        ),
      )}</div>
<div class="grid2">${figure(
        s.claude.projectList,
        barList(
          sessions.projects.map((project) => ({
            label: project.name,
            value: project.prompts,
            display: s.number(project.prompts),
            tip: s.claude.projectTip(project.name, s.number(project.prompts), s.number(project.sessions)),
          })),
          { color: theme.indigo },
        ),
      )}<div class="notes">${lists.join("")}</div></div>`,
    );
  }

  const letter =
    options.letter && !tree
      ? `<section class="sec"><div class="sec-head"><div><div class="sec-no">${String(++sectionNumber).padStart(2, "0")}</div><h2>${esc(s.letter.title)}</h2></div><p class="sec-lead"></p></div><div class="letter">${letterBody(fillLetter(options.letter, report, s))}</div></section>`
      : "";

  const treeNav = tree
    ? `<nav class="tree-nav"><div>${tree.previous ? `<a href="${esc(tree.previous.href)}"><small>← ${esc(s.tree.previous)}</small>${esc(tree.previous.name)}</a>` : ""}</div><div class="mid"><a href="${esc(tree.back)}">${esc(s.tree.back)}</a></div><div class="end">${tree.next ? `<a href="${esc(tree.next.href)}"><small>${esc(s.tree.next)} →</small>${esc(tree.next.name)}</a>` : ""}</div></nav>`
    : "";

  const others = report.others.map(([name, count]) => `${name} ${s.number(count)}`).join(" · ");
  const colophon = `<footer class="colophon"><h2>${esc(s.colophon.title)}</h2><p>${esc(s.colophon.made(s.fullDate(meta.generatedOn)))}</p><ul>${s.colophon
    .notes(s.number(meta.repositoriesScanned), s.number(meta.duplicatesDropped), s.number(totals.otherCommits))
    .map((note) => `<li>${esc(note)}</li>`)
    .join("")}${others ? `<li>${esc(s.colophon.others)}: ${esc(others)}</li>` : ""}</ul></footer>`;

  return `<!doctype html>
<html lang="${s.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(tree ? s.tree.pageTitle(tree.repo.name, meta.year) : s.pageTitle(meta.year, meta.name))}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
${cover}
${day}
${year}
${forest}
${work}
${claude}
${letter}
${treeNav}
${colophon}
</main>
<div id="tip" hidden></div>
<script>${CLIENT}</script>
</body>
</html>
`;
}
