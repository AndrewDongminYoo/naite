/** Small helpers shared by every drawing. */

export const theme = {
  paper: "#f3ede2",
  paperDeep: "#eae2d3",
  ink: "#2b2521",
  inkSoft: "#6b5e53",
  inkFaint: "#9b8d7f",
  line: "#d9cebc",
  /** One hue from light to dark. Magnitude is always drawn with this ramp. */
  wood: ["#efe3cf", "#e2cfae", "#cfb289", "#b28f63", "#8a6646", "#5c4130"],
  heartwood: "#c9a67b",
  sapwood: "#eedfc4",
  grain: "#6b4a34",
  bark: "#3d2c22",
  seal: "#b5402b",
  /** Two series colors, used only where commits and requests share a chart. */
  sienna: "#a9642c",
  indigo: "#3a6ea5",
} as const;

/** Escape text for an element body or a double-quoted attribute. Newlines survive inside attributes. */
export function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\n/g, "&#10;");
}

function channel(hex: string, index: number): number {
  return Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
}

/** Linear blend of two #rrggbb colors. `t` 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const clamp = Math.min(1, Math.max(0, t));
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * clamp)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export function round(value: number, digits = 1): string {
  const text = value.toFixed(digits);
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

/**
 * Thresholds that split the non-zero values into `steps` groups of equal size.
 * A heat map colored this way stays readable when one day dwarfs the rest.
 */
export function quantiles(values: number[], steps: number): number[] {
  const sorted = values.filter((value) => value > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const cuts: number[] = [];
  for (let i = 1; i < steps; i++) cuts.push(sorted[Math.floor((sorted.length * i) / steps)] as number);
  // Equal cuts collapse into one, which happens when most values are the same.
  // A cut at the largest value would leave the group above it empty, so it is dropped.
  const smallest = sorted[0] as number;
  const largest = sorted[sorted.length - 1] as number;
  const distinct = [...new Set(cuts)].filter((cut) => cut < largest);
  // With no cut left, two different values would share one color. Split them at the smallest.
  return distinct.length === 0 && smallest < largest ? [smallest] : distinct;
}

/** Color of a value on the wood ramp. Zero is drawn as an empty cell. */
export function heat(value: number, cuts: number[]): string {
  if (value <= 0) return theme.paperDeep;
  let step = 0;
  while (step < cuts.length && value > (cuts[step] as number)) step++;
  // The lowest group takes the lightest step and the highest group the darkest, however many groups remain.
  const top = theme.wood.length - 1;
  return theme.wood[1 + Math.round((step * (top - 1)) / Math.max(1, cuts.length))] as string;
}

const STEMS = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";

/** Name of the year in the sexagenary cycle, for the seal. 2026 is 丙午. */
export function cycleName(year: number): string {
  const offset = (((year - 4) % 60) + 60) % 60;
  return `${STEMS[offset % 10]}${BRANCHES[offset % 12]}`;
}
