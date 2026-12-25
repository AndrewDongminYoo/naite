import { busiestWindow } from "../analyze.ts";
import { dayFromIndex } from "../dates.ts";
import type { RepoStat, Report } from "../report.ts";
import { buildRings, pointAt, pointAtHour, ringPath, ringPolygon, type RingGeometry } from "../rings.ts";
import type { Strings } from "./strings.ts";
import { cycleName, esc, mix, round, theme } from "./svg.ts";

const SIZE = 1100;
const CENTER = SIZE / 2;
const OUTER = 420;
const DIAL = 456;

/** Month of the middle day of a week, 1 to 12. */
function monthOfWeek(report: Report, week: number): number {
  const middle = Math.min(week * 7 + 3, report.meta.lastDay);
  return dayFromIndex(report.meta.year, middle).month;
}

/**
 * Wood color of a ring: darker heartwood at the pith, lighter sapwood outside, banded by month.
 * `position` runs from 0 at the first ring to 1 at the last.
 */
function woodOf(report: Report, week: number, position: number): string {
  const base = mix(theme.heartwood, theme.sapwood, position);
  return monthOfWeek(report, week) % 2 === 0 ? mix(base, theme.grain, 0.13) : base;
}

function weekTip(report: Report, s: Strings, week: number): string {
  const stat = report.weeks[week];
  if (!stat) return "";
  const top = stat.top.map(([name, count]) => `${name} ${s.number(count)}`).join(" · ");
  return [s.weekRange(stat.start, stat.end), s.commits(stat.commits), top].filter(Boolean).join("\n");
}

/** Rings of the main section. Ring `i` is week `report.meta.firstWeek + i`. */
export function mainGeometry(report: Report): RingGeometry {
  return buildRings(report.weekHour.slice(report.meta.firstWeek), {
    outer: OUTER,
    core: 7,
    samples: 72,
    roundness: 0.5,
  });
}

function dial(report: Report, s: Strings): string {
  const out: string[] = [];
  out.push(`<circle cx="${CENTER}" cy="${CENTER}" r="${DIAL}" fill="none" stroke="${theme.line}" stroke-width="1"/>`);
  for (let hour = 0; hour < 24; hour++) {
    const major = hour % 3 === 0;
    const [x1, y1] = pointAtHour(CENTER, CENTER, DIAL, hour);
    const [x2, y2] = pointAtHour(CENTER, CENTER, DIAL + (major ? 9 : 5), hour);
    out.push(
      `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" stroke="${major ? theme.inkSoft : theme.inkFaint}" stroke-width="${major ? 1.2 : 0.8}"/>`,
    );
    if (!major) continue;
    const [x, y] = pointAtHour(CENTER, CENTER, DIAL + 30, hour);
    const label = hour === 0 ? s.midnight : hour === 12 ? s.noon : s.hour(hour);
    out.push(
      `<text x="${round(x)}" y="${round(y)}" class="dial-label" text-anchor="middle" dominant-baseline="central">${esc(label)}</text>`,
    );
  }

  // The busiest three hours, marked on the dial in the one accent color.
  const start = report.rhythm.windowStart;
  const [ax, ay] = pointAtHour(CENTER, CENTER, DIAL, start);
  const [bx, by] = pointAtHour(CENTER, CENTER, DIAL, start + 3);
  out.push(
    `<path d="M${round(ax)} ${round(ay)}A${DIAL} ${DIAL} 0 0 1 ${round(bx)} ${round(by)}" fill="none" stroke="${theme.seal}" stroke-width="4" stroke-linecap="round"/>`,
  );
  return out.join("");
}

function sectionBody(report: Report, s: Strings, geometry: RingGeometry, interactive: boolean): string {
  const out: string[] = [];
  const count = geometry.radii.length;
  const first = report.meta.firstWeek;
  const last = geometry.radii[count - 1] as number[];
  out.push(`<path class="bark" d="${ringPath(last, CENTER, CENTER, 6)}" fill="${theme.bark}" filter="url(#rough)"/>`);
  for (let index = count - 1; index >= 0; index--) {
    const week = first + index;
    const d = ringPath(geometry.radii[index] as number[], CENTER, CENTER);
    const firstOfMonth = index > 0 && monthOfWeek(report, week) !== monthOfWeek(report, week - 1);
    const attributes = interactive
      ? ` class="ring" style="--i:${index}" data-w="${week}" data-tip="${esc(weekTip(report, s, week))}"`
      : "";
    out.push(
      `<path${attributes} d="${d}" fill="${woodOf(report, week, count > 1 ? index / (count - 1) : 1)}" stroke="${theme.grain}" stroke-opacity="${firstOfMonth ? 0.75 : 0.4}" stroke-width="${firstOfMonth ? 1.1 : 0.7}"/>`,
    );
  }
  out.push(`<circle cx="${CENTER}" cy="${CENTER}" r="3.2" fill="${theme.bark}"/>`);

  // The line the core sample is taken along.
  const [ex, ey] = pointAt(CENTER, CENTER, (last[geometry.widest] as number) + 6, geometry.widest, geometry.samples);
  out.push(
    `<line class="core-line" x1="${CENTER}" y1="${CENTER}" x2="${round(ex)}" y2="${round(ey)}" stroke="${theme.ink}" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="2 5" pointer-events="none"/>`,
  );
  return out.join("");
}

const DEFS = `<defs><filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="11"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter></defs>`;

const TEXT_STYLE = `.dial-label{font:500 17px "Pretendard",-apple-system,"Apple SD Gothic Neo",sans-serif;fill:${theme.inkSoft}}`;

/** The cross-section for the page. Rings carry tooltips. The page script adds the class that grows them in. */
export function renderRing(report: Report, s: Strings, geometry: RingGeometry): string {
  return `<svg id="ring" class="ring-svg" viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="${esc(s.ringLabel(report.meta.year))}">${DEFS}<style>${TEXT_STYLE}</style>${dial(report, s)}${sectionBody(report, s, geometry, true)}</svg>`;
}

function seal(year: number, x: number, y: number, size: number): string {
  const name = cycleName(year);
  const half = size / 2;
  return `<g transform="translate(${x} ${y})"><rect width="${size}" height="${size}" rx="${size * 0.14}" fill="${theme.seal}"/><text x="${half}" y="${size * 0.44}" text-anchor="middle" font-family="AppleMyungjo,'Nanum Myeongjo','Noto Serif KR',serif" font-size="${size * 0.4}" fill="${theme.paper}">${name[0]}</text><text x="${half}" y="${size * 0.86}" text-anchor="middle" font-family="AppleMyungjo,'Nanum Myeongjo','Noto Serif KR',serif" font-size="${size * 0.4}" fill="${theme.paper}">${name[1]}</text></g>`;
}

/** The seal alone, for the page. */
export function renderSeal(year: number, size: number): string {
  return `<svg class="seal" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">${seal(year, 0, 0, size)}</svg>`;
}

/** The cross-section alone on paper, with a title block. A file that prints. */
export function renderPoster(report: Report, s: Strings): string {
  const geometry = mainGeometry(report);
  const height = SIZE + 260;
  const serif = `"Iowan Old Style","New York",AppleMyungjo,"Nanum Myeongjo","Noto Serif KR",serif`;
  const sans = `"Pretendard",-apple-system,"Apple SD Gothic Neo",sans-serif`;
  const facts = [
    s.commits(report.totals.commits),
    `${s.tiles.repos} ${s.number(report.totals.repos)}`,
    `${s.tiles.activeDays} ${s.number(report.totals.activeDays)}`,
  ].join("  ·  ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${height}" width="${SIZE}" height="${height}">
<rect width="${SIZE}" height="${height}" fill="${theme.paper}"/>
${DEFS}<style>${TEXT_STYLE}</style>
${dial(report, s)}${sectionBody(report, s, geometry, false)}
<text x="90" y="${SIZE + 70}" font-family='${serif}' font-size="64" fill="${theme.ink}">${esc(s.title(report.meta.year))}</text>
<text x="92" y="${SIZE + 122}" font-family='${sans}' font-size="24" fill="${theme.inkSoft}">${esc(report.meta.name)}</text>
<text x="92" y="${SIZE + 166}" font-family='${sans}' font-size="20" fill="${theme.inkSoft}">${esc(facts)}</text>
<rect x="92" y="${SIZE + 196}" width="30" height="4" rx="2" fill="${theme.seal}"/>
<text x="134" y="${SIZE + 205}" font-family='${sans}' font-size="20" fill="${theme.inkSoft}">${esc(s.busiestKey(s.hourRange(report.rhythm.windowStart, 3), s.percent(report.rhythm.windowShare)))}</text>
${seal(report.meta.year, SIZE - 90 - 76, SIZE + 30, 76)}
</svg>
`;
}

/** A strip along the widest direction, pith on the left and bark on the right. */
export function renderCoreSample(report: Report, s: Strings, geometry: RingGeometry): string {
  const width = 1100;
  const left = 14;
  const right = width - 26;
  const top = 6;
  const height = 44;
  const k = geometry.widest;
  const count = geometry.radii.length;
  const first = report.meta.firstWeek;
  const edges = [geometry.core, ...geometry.radii.map((ring) => ring[k] as number)];
  const span = (edges[edges.length - 1] as number) - geometry.core;
  const x = (radius: number) => left + ((radius - geometry.core) / span) * (right - left);

  const out: string[] = [];
  let lastLabel = -Infinity;
  for (let index = 0; index < count; index++) {
    const week = first + index;
    const x0 = x(edges[index] as number);
    const x1 = x(edges[index + 1] as number);
    out.push(
      `<rect class="core-cell" data-w="${week}" data-tip="${esc(weekTip(report, s, week))}" x="${round(x0)}" y="${top}" width="${round(x1 - x0)}" height="${height}" fill="${woodOf(report, week, count > 1 ? index / (count - 1) : 1)}" stroke="${theme.grain}" stroke-opacity="0.45" stroke-width="0.6"/>`,
    );
    const month = monthOfWeek(report, week);
    if (index === 0 || month !== monthOfWeek(report, week - 1)) {
      out.push(
        `<line x1="${round(x0)}" y1="${top + height}" x2="${round(x0)}" y2="${top + height + 7}" stroke="${theme.inkFaint}" stroke-width="1"/>`,
      );
      // Label a month only where it has room. The early months are thin.
      if (x0 - lastLabel >= 44) {
        out.push(`<text x="${round(x0)}" y="${top + height + 24}" class="core-label">${esc(s.month(month))}</text>`);
        lastLabel = x0;
      }
    }
  }
  out.push(`<rect x="${right}" y="${top - 1}" width="10" height="${height + 2}" rx="2" fill="${theme.bark}"/>`);
  out.push(`<circle cx="${left}" cy="${top + height / 2}" r="3.2" fill="${theme.bark}"/>`);
  return `<svg class="core-svg" viewBox="0 0 ${width} ${top + height + 34}" role="img" aria-label="${esc(s.coreTitle)}">${out.join("")}</svg>`;
}

/** Twelve small sections, one per month, showing which way each month leaned. */
export function renderMonthShapes(report: Report, s: Strings): string {
  const cell = 150;
  const radius = 52;
  const out: string[] = [];
  const lastMonth = dayFromIndex(report.meta.year, report.meta.lastDay).month;
  // A tree planted during the year has no shape for the months before it was planted.
  const firstMonth = dayFromIndex(report.meta.year, report.meta.firstWeek * 7).month;
  for (let month = firstMonth; month <= lastMonth; month++) {
    const hours = report.monthHour[month - 1] as number[];
    const total = hours.reduce((sum, value) => sum + value, 0);
    const cx = cell / 2;
    const cy = 64;
    const parts: string[] = [];
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${theme.line}" stroke-width="1"/>`);
    parts.push(
      `<line x1="${cx}" y1="${cy - radius}" x2="${cx}" y2="${cy - radius - 5}" stroke="${theme.inkFaint}" stroke-width="1"/>`,
    );
    let label = "";
    if (total > 0) {
      const geometry = buildRings([hours], {
        outer: radius,
        core: 0,
        samples: 60,
        sigma: 1.1,
        power: 1,
        roundness: 0.18,
      });
      parts.push(
        `<path d="${ringPath(geometry.radii[0] as number[], cx, cy)}" fill="${theme.wood[3]}" stroke="${theme.grain}" stroke-width="1"/>`,
      );
      parts.push(`<circle cx="${cx}" cy="${cy}" r="2" fill="${theme.bark}"/>`);
      label = s.hourRange(busiestWindow(hours, 3).start, 3);
    }
    parts.push(
      `<text x="${cx}" y="${cy + radius + 26}" class="shape-month" text-anchor="middle">${esc(s.month(month))}</text>`,
    );
    parts.push(`<text x="${cx}" y="${cy + radius + 45}" class="shape-note" text-anchor="middle">${esc(label)}</text>`);
    const tip = [s.month(month), s.commits(total), label].filter(Boolean).join("\n");
    out.push(
      `<svg class="shape" viewBox="0 0 ${cell} ${cy + radius + 54}" data-tip="${esc(tip)}" role="img" aria-label="${esc(tip)}">${parts.join("")}</svg>`,
    );
  }
  return `<div class="shapes">${out.join("")}</div>`;
}

/** Draw one repository as a small section centered in a square of side `box`. */
function treeOf(repo: RepoStat, weeks: number, radius: number, box: number): string {
  const from = repo.firstWeek;
  const rows = Array.from({ length: Math.max(1, weeks - from) }, () => new Array<number>(24).fill(0));
  for (const [week, hour, count] of repo.cells) {
    const row = rows[week - from];
    if (row) row[hour] = count;
  }
  const old = !repo.bornThisYear;
  const core = old ? radius * 0.2 : Math.min(1.2, radius * 0.2);
  const geometry = buildRings(rows, { outer: radius, core, samples: 40, sigma: 1.6, roundness: 0.55 });
  const c = box / 2;
  const last = geometry.radii[geometry.radii.length - 1] as number[];
  const lines: string[] = [];
  let drawn = core;
  for (let i = 0; i < geometry.radii.length - 1; i++) {
    const ring = geometry.radii[i] as number[];
    const mean = ring.reduce((sum, value) => sum + value, 0) / ring.length;
    // Rings closer than a pixel and a half would only smear, so they are skipped.
    if (mean - drawn < 1.5) continue;
    drawn = mean;
    lines.push(`M${ringPolygon(ring, c, c).replace(/ /g, "L")}Z`);
  }
  return [
    `<polygon points="${ringPolygon(last, c, c, Math.max(1, radius * 0.045))}" fill="${theme.bark}"/>`,
    `<polygon points="${ringPolygon(last, c, c)}" fill="${theme.sapwood}"/>`,
    lines.length > 0
      ? `<path d="${lines.join("")}" fill="none" stroke="${theme.grain}" stroke-opacity="0.6" stroke-width="0.6"/>`
      : "",
    `<circle cx="${c}" cy="${c}" r="${round(old ? core : 1)}" fill="${old ? theme.wood[4] : theme.bark}"/>`,
  ].join("");
}

/** Repositories in the order they were planted: older trees first, then by the day each was planted. */
export function plantingOrder(repos: RepoStat[]): RepoStat[] {
  const key = (repo: RepoStat) => `${repo.bornThisYear ? 1 : 0}${repo.born ?? ""}`;
  return [...repos].sort((a, b) => key(a).localeCompare(key(b)) || a.name.localeCompare(b.name));
}

/** True when a repository's busiest three hours lie between 18:00 and 05:00. */
export function leansToNight(repo: RepoStat): boolean {
  return repo.windowStart >= 18 || repo.windowStart <= 2;
}

const MOON = `<svg class="moon" viewBox="0 0 12 12" aria-hidden="true"><path d="M8.4 1.3a5 5 0 1 0 2.4 7.6A4.1 4.1 0 0 1 8.4 1.3Z" fill="currentColor"/></svg>`;

/**
 * One tree per repository, in planting order. Area follows the commit count.
 * A tree links to its own page when `links` names one for it.
 */
export function renderForest(report: Report, s: Strings, links?: Map<string, string>): string {
  const widest = 84;
  const largest = Math.max(...report.repos.map((repo) => repo.commits));
  const trees = plantingOrder(report.repos).map((repo) => {
    const radius = Math.max(4, widest * Math.sqrt(repo.commits / largest));
    const box = Math.ceil(2 * (radius + Math.max(3, radius * 0.08)));
    const night = leansToNight(repo);
    const tip = s.forest.tip(
      repo.name,
      s.number(repo.commits),
      s.number(repo.ins),
      s.number(repo.del),
      s.number(repo.activeDays),
      s.hourRange(repo.windowStart, 3),
      repo.topLanguage,
    );
    const origin = repo.bornThisYear
      ? s.forest.planted(s.date(repo.born ?? repo.first))
      : repo.born
        ? s.forest.since(Number(repo.born.slice(0, 4)))
        : "";
    const figure = `<figure class="tree" style="width:${Math.max(118, box)}px" data-tip="${esc(tip)}"><svg viewBox="0 0 ${box} ${box}" width="${box}" height="${box}" role="img" aria-label="${esc(repo.name)}">${treeOf(repo, report.meta.weeks, radius, box)}</svg><figcaption><span class="tree-name">${esc(repo.name)}${night ? MOON : ""}</span><span class="tree-count">${esc(s.number(repo.commits))}</span><span class="tree-origin">${esc(origin)}</span></figcaption></figure>`;
    const href = links?.get(repo.name);
    return href ? `<a class="tree-link" href="${esc(href)}">${figure}</a>` : figure;
  });
  return `<div class="forest">${trees.join("")}</div>`;
}
