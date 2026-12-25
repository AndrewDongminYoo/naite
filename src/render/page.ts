import { dayFromIndex } from "../dates.ts";
import type { Pair, Report } from "../report.ts";
import { barList, calendarHeat, heatLegend, hourBars, monthBars, sharePair, weekdayHeat } from "./charts.ts";
import { CLIENT } from "./client.ts";
import { mainGeometry, renderCoreSample, renderForest, renderMonthShapes, renderRing, renderSeal } from "./ring.ts";
import type { Strings } from "./strings.ts";
import { STYLE } from "./style.ts";
import { cycleName, esc, theme } from "./svg.ts";

export type PageOptions = { letter: string | null };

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
  return `<div class="tile"><div class="tile-num">${esc(number)}${suffix ? `<small>${esc(suffix)}</small>` : ""}</div><div class="tile-label">${esc(label)}</div><div class="tile-note">${esc(note)}</div></div>`;
}

function figure(title: string, body: string, note = "", wide = false): string {
  return `<figure class="fig${wide ? " wide" : ""}"><h3>${esc(title)}</h3>${body}${note ? `<p class="fig-note">${esc(note)}</p>` : ""}</figure>`;
}

function chips(pairs: Pair[], s: Strings, mono = false): string {
  return `<div class="chips">${pairs
    .map(([name, count]) => `<span class="chip${mono ? " mono" : ""}">${esc(name)}<b>${esc(s.number(count))}</b></span>`)
    .join("")}</div>`;
}

function repoTable(report: Report, s: Strings): string {
  const head = s.forest.columns.map((column) => `<th>${esc(column)}</th>`).join("");
  const rows = report.repos
    .map(
      (repo) =>
        `<tr><td>${esc(repo.name)}</td><td>${esc(s.number(repo.commits))}</td><td>${esc(s.number(repo.ins))}</td><td>${esc(s.number(repo.del))}</td><td>${esc(s.number(repo.activeDays))}</td><td>${esc(s.date(repo.first))}</td><td>${esc(s.hour(repo.peakHour))}</td><td>${esc(repo.topLanguage ?? "")}</td></tr>`,
    )
    .join("");
  return `<details><summary>${esc(s.forest.table)}</summary><div class="table-scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div></details>`;
}

/**
 * Replace `{{name}}` placeholders in a letter with numbers from the report,
 * so that the letter stays true when the page is generated again.
 * `{{hours:21-24}}` is the number of commits made from 21:00 up to 24:00. An unknown name is left as it is.
 */
export function fillLetter(text: string, report: Report, s: Strings): string {
  const largest = report.repos[0];
  const topType = report.types[0];
  const values: Record<string, string | undefined> = {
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
  };
  return text.replace(/\{\{\s*([A-Za-z]+)(?::(\d{1,2})-(\d{1,2}))?\s*\}\}/g, (whole, name: string, from?: string, to?: string) => {
    if (name === "hours" && from !== undefined && to !== undefined) {
      const start = Number(from);
      const end = Number(to);
      if (start >= end || end > 24) return whole;
      return s.number(report.byHour.slice(start, end).reduce((sum, value) => sum + value, 0));
    }
    return values[name] ?? whole;
  });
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
  const geometry = mainGeometry(report);
  const elapsed = meta.lastDay + 1;
  // The last day the report covers. For a past year this is December 31, not the day of the run.
  const today = dayFromIndex(meta.year, meta.lastDay).iso;
  const widestHour = Math.round((geometry.widest * 24) / geometry.samples) % 24;
  const span = s.weekRange(`${meta.year}-01-01`, today);
  let sectionNumber = 0;
  const section = (title: string, lead: string, body: string): string => {
    sectionNumber++;
    return `<section class="sec"><div class="sec-head"><div><div class="sec-no">${String(sectionNumber).padStart(2, "0")}</div><h2>${esc(title)}</h2></div><p class="sec-lead">${esc(lead)}</p></div>${body}</section>`;
  };

  const cover = `<header class="cover">
<div class="cover-text">
<div class="kicker">${renderSeal(meta.year, 44)}<span>${meta.year} · ${cycleName(meta.year)}</span></div>
<h1>${esc(s.title(meta.year))}</h1>
${meta.name ? `<div class="byline">${esc(meta.name)}</div>` : ""}
<p class="lead">${esc(s.lead(s.number(totals.commits)))}</p>
<div class="how">${esc(s.howToRead)}</div>
<ul class="legend">${s.legend.map((line, index) => `<li>${LEGEND_ICONS[index] ?? ""}<span>${esc(line)}</span></li>`).join("")}</ul>
<p class="finding">${esc(s.finding(s.hourRange(rhythm.windowStart, 3), s.percent(rhythm.windowShare)))}</p>
<div class="actions"><button type="button" id="regrow">${esc(s.regrow)}</button><a href="ring.svg">${esc(s.poster)}</a></div>
</div>
<div class="ring-wrap">${renderRing(report, s, geometry)}<script>document.getElementById("ring").classList.add("grow")</script><div id="grow-caption" class="grow-caption" data-span="${esc(span)}">${esc(span)}</div></div>
</header>
<div class="core"><h3>${esc(s.coreTitle)}</h3><div class="scroll-x">${renderCoreSample(report, s, geometry)}</div><p class="fig-note">${esc(s.coreNote(s.hour(widestHour)))}</p></div>
<div class="tiles">
${tile(s.number(totals.commits), s.tiles.commits, span)}
${tile(s.number(totals.activeDays), s.tiles.activeDays, s.tiles.activeDaysNote(s.number(elapsed)))}
${tile(s.number(totals.repos), s.tiles.repos, s.tiles.reposNote(s.number(totals.bornRepos)))}
${report.streak ? tile(s.number(report.streak.days), s.tiles.streak, `${s.date(report.streak.start)} ~ ${s.date(report.streak.end)}`, s.tiles.streakUnit) : ""}
${tile(s.compact(totals.ins), s.tiles.lines, s.tiles.linesNote(s.compact(totals.del)))}
${tile(s.compact(totals.filesTouched), s.tiles.files, s.tiles.filesNote)}
</div>`;

  const day = section(
    s.day.title,
    s.day.lead(
      s.hour(rhythm.peakHour),
      s.hour(rhythm.quietHour),
      s.number(rhythm.smallHours),
      s.percent(rhythm.weekendShare),
    ),
    `<div class="grid2">${figure(s.day.hours, hourBars(report, s))}${figure(s.day.weekdays, weekdayHeat(report, s) + heatLegend(s))}</div>${figure(s.day.months, renderMonthShapes(report, s), s.day.monthsNote, true)}`,
  );

  const streakOpen = report.streak?.end === meta.generatedOn;
  const yearLead = [
    s.year.lead(s.number(elapsed), s.number(totals.activeDays)),
    report.streak
      ? s.year.streak(s.date(report.streak.start), s.date(report.streak.end), s.number(report.streak.days))
      : "",
    streakOpen ? s.year.streakOpen : "",
  ]
    .filter(Boolean)
    .join(" ");
  const notes: string[] = [];
  if (report.busiestDay) {
    const repos = report.busiestDay.repos.map(([name, count]) => `${name} ${s.number(count)}`).join(" · ");
    notes.push(
      `<div class="note"><h3>${esc(s.year.busiest)}</h3><p>${esc(s.year.busiestLead(s.date(report.busiestDay.date), s.number(report.busiestDay.commits)))}</p><ul><li>${esc(repos)}</li>${report.busiestDay.subjects.map((subject) => `<li>${esc(subject)}</li>`).join("")}</ul></div>`,
    );
  }
  if (report.firstCommit) {
    const first = report.firstCommit;
    notes.push(
      `<div class="note"><h3>${esc(s.year.first)}</h3><p>${esc(s.year.firstLead(s.date(first.date), first.time, first.repo))}</p><ul><li>${esc(first.subject)}</li></ul></div>`,
    );
  }
  if (report.lastCommit) {
    const last = report.lastCommit;
    notes.push(
      `<div class="note"><h3>${esc(s.year.latest)}</h3><p>${esc(s.year.firstLead(s.date(last.date), last.time, last.repo))}</p><ul><li>${esc(last.subject)}</li></ul></div>`,
    );
  }
  const year = section(
    s.year.title,
    yearLead,
    `<figure class="fig wide cal"><h3>${esc(s.year.calendar)}</h3><div class="scroll-x">${calendarHeat(report, s)}</div>${heatLegend(s)}</figure><div class="grid2">${figure(s.year.months, monthBars(report, s))}<div class="notes">${notes.join("")}</div></div>`,
  );

  const forest = section(
    s.forest.title,
    s.forest.lead(s.number(totals.repos), s.number(totals.bornRepos)),
    `${renderForest(report, s)}<p class="fig-note">${esc(s.forest.order)}</p>${repoTable(report, s)}`,
  );

  const topType = report.types[0];
  const work = section(
    s.work.title,
    topType ? s.work.lead(s.percent(report.conventionalShare), topType[0], s.number(topType[1])) : "",
    `<div class="grid2">${figure(
      s.work.types,
      barList(
        report.types.map(([name, count]) => ({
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
    )}</div><div class="grid2">${figure(s.work.scopes, chips(report.scopes, s, true))}${report.emojis.length > 0 ? figure(s.work.emojis, chips(report.emojis, s)) : ""}</div>`,
  );

  let claude = "";
  const sessions = report.sessions;
  if (sessions) {
    const prose = [
      sessions.busiestDay
        ? s.claude.busiest(
            s.date(sessions.busiestDay.date),
            s.number(sessions.busiestDay.prompts),
            s.number(sessions.busiestDay.sessions),
          )
        : "",
      sessions.longest
        ? s.claude.longest(sessions.longest.project, s.date(sessions.longest.date), sessions.longest.hours.toFixed(1))
        : "",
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
          sessions.tools.map(([name, count]) => ({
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
      )}<div class="notes">${figure(s.claude.skillList, chips(sessions.skills, s, true))}${figure(s.claude.agentList, chips(sessions.agents, s, true))}${figure(s.claude.modelList, chips(sessions.models, s, true))}</div></div>`,
    );
  }

  const letter = options.letter
    ? `<section class="sec"><div class="sec-head"><div><div class="sec-no">${String(++sectionNumber).padStart(2, "0")}</div><h2>${esc(s.letter.title)}</h2></div><p class="sec-lead"></p></div><div class="letter">${letterBody(fillLetter(options.letter, report, s))}</div></section>`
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
<title>${esc(s.pageTitle(meta.year, meta.name))}</title>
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
${colophon}
</main>
<div id="tip" hidden></div>
<script>${CLIENT}</script>
</body>
</html>
`;
}
