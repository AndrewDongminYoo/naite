import { dayFromIndex, dayOfYear, weekdayIndex } from "../dates.ts";
import type { Report } from "../report.ts";
import type { Strings } from "./strings.ts";
import { esc, heat, quantiles, round, theme } from "./svg.ts";

/** A bar that stands on the baseline with a rounded top. */
function column(x: number, baseline: number, width: number, height: number, fill: string): string {
  if (height <= 0) return "";
  const r = Math.min(3, width / 2, height);
  const top = baseline - height;
  return `<path d="M${round(x)} ${round(baseline)}V${round(top + r)}Q${round(x)} ${round(top)} ${round(x + r)} ${round(top)}H${round(x + width - r)}Q${round(x + width)} ${round(top)} ${round(x + width)} ${round(top + r)}V${round(baseline)}Z" fill="${fill}"/>`;
}

/** Twenty-four columns. The busiest three hours are drawn in the darkest step. */
export function hourBars(report: Report, s: Strings): string {
  const width = 720;
  const baseline = 178;
  const plot = 140;
  const step = (width - 16) / 24;
  const bar = step - 8;
  const most = Math.max(...report.byHour, 1);
  const peak = report.rhythm.peakHour;
  const out: string[] = [];
  for (let hour = 0; hour < 24; hour++) {
    const value = report.byHour[hour] as number;
    const x = 8 + hour * step + 4;
    const inWindow = (hour - report.rhythm.windowStart + 24) % 24 < 3;
    const height = (value / most) * plot;
    out.push(column(x, baseline, bar, height, inWindow ? (theme.wood[5] as string) : (theme.wood[3] as string)));
    if (hour === peak) {
      out.push(
        `<text x="${round(x + bar / 2)}" y="${round(baseline - height - 8)}" class="chart-value" text-anchor="middle">${esc(s.number(value))}</text>`,
      );
    }
    if (hour % 3 === 0) {
      out.push(
        `<text x="${round(x + bar / 2)}" y="${baseline + 20}" class="chart-axis" text-anchor="middle">${esc(s.hour(hour))}</text>`,
      );
    }
    out.push(
      `<rect class="hit" x="${round(8 + hour * step)}" y="20" width="${round(step)}" height="${baseline - 20}" data-tip="${esc(s.day.hourTip(hour, s.number(value)))}"/>`,
    );
  }
  out.push(
    `<line x1="8" y1="${baseline}" x2="${width - 8}" y2="${baseline}" stroke="${theme.line}" stroke-width="1"/>`,
  );
  return `<svg class="chart" viewBox="0 0 ${width} 206" role="img" aria-label="${esc(s.day.hours)}">${out.join("")}</svg>`;
}

export function heatLegend(s: Strings): string {
  const swatches = theme.wood
    .slice(1)
    .map((color) => `<span class="swatch" style="background:${color}"></span>`)
    .join("");
  return `<div class="heat-legend"><span>${esc(s.less)}</span>${swatches}<span>${esc(s.more)}</span></div>`;
}

/** Seven rows of twenty-four cells. */
export function weekdayHeat(report: Report, s: Strings): string {
  const width = 720;
  const left = 34;
  const top = 26;
  const stepX = (width - left - 6) / 24;
  const stepY = 25;
  const cuts = quantiles(report.weekdayHour.flat(), 5);
  const out: string[] = [];
  for (let hour = 0; hour < 24; hour += 3) {
    out.push(
      `<text x="${round(left + hour * stepX + (stepX - 2) / 2)}" y="16" class="chart-axis" text-anchor="middle">${esc(s.hour(hour))}</text>`,
    );
  }
  for (let weekday = 0; weekday < 7; weekday++) {
    const y = top + weekday * stepY;
    out.push(
      `<text x="${left - 12}" y="${y + (stepY - 2) / 2}" class="chart-axis" text-anchor="end" dominant-baseline="central">${esc(s.weekdays[weekday] as string)}</text>`,
    );
    for (let hour = 0; hour < 24; hour++) {
      const value = (report.weekdayHour[weekday] as number[])[hour] as number;
      out.push(
        `<rect x="${round(left + hour * stepX)}" y="${y}" width="${round(stepX - 2)}" height="${stepY - 2}" rx="2.5" fill="${heat(value, cuts)}" data-tip="${esc(s.day.cellTip(s.weekdays[weekday] as string, hour, s.number(value)))}"/>`,
      );
    }
  }
  return `<svg class="chart" viewBox="0 0 ${width} ${top + 7 * stepY + 2}" role="img" aria-label="${esc(s.day.weekdays)}">${out.join("")}</svg>`;
}

/** Every day of the year as a cell, a column per week, Monday at the top. */
export function calendarHeat(report: Report, s: Strings): string {
  const { year, lastDay, daysInYear } = report.meta;
  const offset = weekdayIndex(year, 1, 1);
  const step = 18;
  const left = 30;
  const top = 24;
  const cuts = quantiles(report.byDay, 5);
  const out: string[] = [];
  for (let month = 1; month <= 12; month++) {
    const column = Math.floor((dayOfYear(year, month, 1) + offset) / 7);
    out.push(`<text x="${left + column * step}" y="14" class="chart-axis">${esc(s.month(month))}</text>`);
  }
  for (const weekday of [0, 2, 4, 6]) {
    out.push(
      `<text x="${left - 10}" y="${top + weekday * step + 7.5}" class="chart-axis" text-anchor="end" dominant-baseline="central">${esc(s.weekdays[weekday] as string)}</text>`,
    );
  }
  for (let index = 0; index < daysInYear; index++) {
    const column = Math.floor((index + offset) / 7);
    const row = (index + offset) % 7;
    const x = left + column * step;
    const y = top + row * step;
    if (index > lastDay) {
      out.push(
        `<rect x="${x + 0.5}" y="${y + 0.5}" width="14" height="14" rx="2.5" fill="none" stroke="${theme.line}" stroke-width="1"/>`,
      );
      continue;
    }
    const value = report.byDay[index] as number;
    const day = dayFromIndex(year, index);
    out.push(
      `<rect x="${x}" y="${y}" width="15" height="15" rx="2.5" fill="${heat(value, cuts)}" data-tip="${esc(s.year.dayTip(s.date(day.iso), s.weekdays[row] as string, s.number(value)))}"/>`,
    );
  }
  const columns = Math.floor((daysInYear - 1 + offset) / 7) + 1;
  return `<svg class="chart" viewBox="0 0 ${left + columns * step + 4} ${top + 7 * step}" role="img" aria-label="${esc(s.year.calendar)}">${out.join("")}</svg>`;
}

/** Twelve columns of commits per month. Only the tallest carries its number. */
export function monthBars(report: Report, s: Strings): string {
  const width = 720;
  const baseline = 178;
  const plot = 140;
  const step = (width - 16) / 12;
  const bar = step - 22;
  const counts = report.byMonth.map((month) => month.commits);
  const most = Math.max(...counts, 1);
  const tallest = counts.indexOf(most);
  const out: string[] = [];
  report.byMonth.forEach((month, index) => {
    const x = 8 + index * step + 11;
    const height = (month.commits / most) * plot;
    out.push(column(x, baseline, bar, height, theme.wood[3] as string));
    if (index === tallest) {
      out.push(
        `<text x="${round(x + bar / 2)}" y="${round(baseline - height - 8)}" class="chart-value" text-anchor="middle">${esc(s.number(month.commits))}</text>`,
      );
    }
    out.push(
      `<text x="${round(x + bar / 2)}" y="${baseline + 20}" class="chart-axis" text-anchor="middle">${esc(s.month(index + 1))}</text>`,
    );
    out.push(
      `<rect class="hit" x="${round(8 + index * step)}" y="20" width="${round(step)}" height="${baseline - 20}" data-tip="${esc(s.year.monthTip(s.month(index + 1), s.number(month.commits), s.number(month.ins), s.number(month.del)))}"/>`,
    );
  });
  out.push(
    `<line x1="8" y1="${baseline}" x2="${width - 8}" y2="${baseline}" stroke="${theme.line}" stroke-width="1"/>`,
  );
  return `<svg class="chart" viewBox="0 0 ${width} 206" role="img" aria-label="${esc(s.year.months)}">${out.join("")}</svg>`;
}

export type BarRow = { label: string; value: number; display: string; tip: string };

/** Horizontal bars as plain HTML, sorted by the caller. One hue, because the length carries the value. */
export function barList(rows: BarRow[], options: { color?: string } = {}): string {
  const most = Math.max(...rows.map((row) => row.value), 1);
  const color = options.color ?? theme.wood[3];
  return `<div class="bars">${rows
    .map(
      (row) =>
        `<div class="bar-row" data-tip="${esc(row.tip)}"><span class="bar-label">${esc(row.label)}</span><span class="bar-track"><span class="bar-fill" style="width:${round((row.value / most) * 100, 2)}%;background:${color}"></span></span><span class="bar-value">${esc(row.display)}</span></div>`,
    )
    .join("")}</div>`;
}

/**
 * Commits above the hour axis and typed requests below it.
 * Each side is a share of its own total, so one scale serves both.
 */
export function sharePair(report: Report, s: Strings): string {
  const sessions = report.sessions;
  if (!sessions) return "";
  const width = 720;
  const upper = 132;
  const lower = 168;
  const plot = 104;
  const step = (width - 16) / 24;
  const bar = step - 8;
  const commitTotal = report.byHour.reduce((sum, value) => sum + value, 0) || 1;
  const promptTotal = sessions.byHour.reduce((sum, value) => sum + value, 0) || 1;
  const commitShare = report.byHour.map((value) => value / commitTotal);
  const promptShare = sessions.byHour.map((value) => value / promptTotal);
  const most = Math.max(...commitShare, ...promptShare, 0.0001);
  const out: string[] = [];
  for (let hour = 0; hour < 24; hour++) {
    const x = 8 + hour * step + 4;
    const up = ((commitShare[hour] as number) / most) * plot;
    const down = ((promptShare[hour] as number) / most) * plot;
    out.push(column(x, upper, bar, up, theme.sienna));
    if (down > 0) {
      const r = Math.min(3, bar / 2, down);
      out.push(
        `<path d="M${round(x)} ${lower}V${round(lower + down - r)}Q${round(x)} ${round(lower + down)} ${round(x + r)} ${round(lower + down)}H${round(x + bar - r)}Q${round(x + bar)} ${round(lower + down)} ${round(x + bar)} ${round(lower + down - r)}V${lower}Z" fill="${theme.indigo}"/>`,
      );
    }
    if (hour % 3 === 0) {
      out.push(
        `<text x="${round(x + bar / 2)}" y="${(upper + lower) / 2}" class="chart-axis" text-anchor="middle" dominant-baseline="central">${esc(s.hour(hour))}</text>`,
      );
    }
    out.push(
      `<rect class="hit" x="${round(8 + hour * step)}" y="${upper - plot}" width="${round(step)}" height="${plot}" data-tip="${esc(s.claude.shareTip(s.claude.seriesCommits, hour, s.percent(commitShare[hour] as number), s.number(report.byHour[hour] as number)))}"/>`,
    );
    out.push(
      `<rect class="hit" x="${round(8 + hour * step)}" y="${lower}" width="${round(step)}" height="${plot}" data-tip="${esc(s.claude.shareTip(s.claude.seriesPrompts, hour, s.percent(promptShare[hour] as number), s.number(sessions.byHour[hour] as number)))}"/>`,
    );
  }
  out.push(`<line x1="8" y1="${upper}" x2="${width - 8}" y2="${upper}" stroke="${theme.line}" stroke-width="1"/>`);
  out.push(`<line x1="8" y1="${lower}" x2="${width - 8}" y2="${lower}" stroke="${theme.line}" stroke-width="1"/>`);
  const legend = `<div class="series-legend"><span><i style="background:${theme.sienna}"></i>${esc(s.claude.seriesCommits)}</span><span><i style="background:${theme.indigo}"></i>${esc(s.claude.seriesPrompts)}</span></div>`;
  return `${legend}<svg class="chart" viewBox="0 0 ${width} ${lower + plot + 8}" role="img" aria-label="${esc(s.claude.rhythm)}">${out.join("")}</svg>`;
}
