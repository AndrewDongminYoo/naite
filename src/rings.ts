/**
 * Geometry of the cross-section.
 *
 * The angle is the hour of the day: midnight at the top, clockwise.
 * One ring is one week, the first week at the pith and the last under the bark.
 * A ring is thicker toward the hours that held more commits that week,
 * so the whole section leans toward the hours where the year was spent.
 */

export type RingOptions = {
  /** Radius of the widest point of the outermost ring. */
  outer: number;
  /** Radius of the pith, where the first ring starts. */
  core?: number;
  /** Points around the circle. */
  samples?: number;
  /** Width of the smoothing across hours, in hours. */
  sigma?: number;
  /** Exponent applied to the smoothed count. Below 1 keeps one loud week from flattening the rest. */
  power?: number;
  /** Narrowest radius divided by widest radius. 1 is a circle. */
  roundness?: number;
};

export type RingGeometry = {
  samples: number;
  core: number;
  /** radii[week][sample]: outer edge of that ring. */
  radii: number[][];
  /** Sample index where the section is widest. */
  widest: number;
  /** Radius of the outermost ring at its widest and narrowest points. */
  outer: number;
  inner: number;
};

function circularDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 24;
  return d > 12 ? 24 - d : d;
}

/** Hourly counts of one week, smoothed around the clock and sampled at `samples` angles. */
export function smoothHours(hours: number[], samples: number, sigma: number): number[] {
  const out = new Array<number>(samples).fill(0);
  const reach = 2 * sigma * sigma;
  for (let k = 0; k < samples; k++) {
    const at = (k * 24) / samples;
    let sum = 0;
    for (let hour = 0; hour < 24; hour++) {
      const count = hours[hour] ?? 0;
      if (count === 0) continue;
      // A count belongs to the middle of its hour.
      const d = circularDistance(at, hour + 0.5);
      sum += count * Math.exp(-(d * d) / reach);
    }
    out[k] = sum;
  }
  return out;
}

export function buildRings(weekHour: number[][], options: RingOptions): RingGeometry {
  const samples = options.samples ?? 72;
  const sigma = options.sigma ?? 1.25;
  const power = options.power ?? 0.6;
  const roundness = options.roundness ?? 0.5;
  const core = options.core ?? 0;
  const weeks = weekHour.length;

  const growth = weekHour.map((hours) => smoothHours(hours, samples, sigma).map((value) => value ** power));
  const total = new Array<number>(samples).fill(0);
  for (const ring of growth) for (let k = 0; k < samples; k++) (total[k] as number) += ring[k] as number;
  const most = Math.max(...total);
  const least = Math.min(...total);

  // Every ring gets the same base thickness all the way around.
  // The base is the amount that makes narrowest/widest equal the requested roundness.
  // The pith is part of both radii, so the growth outside it needs a slightly different ratio.
  const span = options.outer - core;
  const ratio = Math.min(0.99, Math.max(0.01, (roundness * options.outer - core) / span));
  let base = most > 0 ? (ratio * most - least) / (weeks * (1 - ratio)) : 1;
  if (!(base > 0)) base = most > 0 ? most / (weeks * 200) : 1;

  const scale = (options.outer - core) / (weeks * base + most);
  const radii: number[][] = [];
  const edge = new Array<number>(samples).fill(core);
  for (const ring of growth) {
    for (let k = 0; k < samples; k++) (edge[k] as number) += scale * (base + (ring[k] as number));
    radii.push([...edge]);
  }

  let widest = 0;
  for (let k = 1; k < samples; k++) if ((total[k] as number) > (total[widest] as number)) widest = k;
  return { samples, core, radii, widest, outer: Math.max(...edge), inner: Math.min(...edge) };
}

/** Point at `radius` from the center, at sample `k` of `samples`. Sample 0 points up. */
export function pointAt(cx: number, cy: number, radius: number, k: number, samples: number): [number, number] {
  const angle = (2 * Math.PI * k) / samples - Math.PI / 2;
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
}

/** Point at `radius` from the center, at a clock position given in hours. */
export function pointAtHour(cx: number, cy: number, radius: number, hour: number): [number, number] {
  return pointAt(cx, cy, radius, hour, 24);
}

function fixed(value: number): string {
  const text = value.toFixed(1);
  return text.endsWith(".0") ? text.slice(0, -2) : text;
}

/** Closed Catmull-Rom spline through the radii of one ring, as an SVG path. */
export function ringPath(radii: number[], cx: number, cy: number, grow = 0): string {
  const n = radii.length;
  const points = radii.map((radius, k) => pointAt(cx, cy, radius + grow, k, n));
  const at = (i: number) => points[((i % n) + n) % n] as [number, number];
  let d = `M${fixed(at(0)[0])} ${fixed(at(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${fixed(p1[0] + (p2[0] - p0[0]) / 6)} ${fixed(p1[1] + (p2[1] - p0[1]) / 6)} `;
    d += `${fixed(p2[0] - (p3[0] - p1[0]) / 6)} ${fixed(p2[1] - (p3[1] - p1[1]) / 6)} `;
    d += `${fixed(p2[0])} ${fixed(p2[1])}`;
  }
  return `${d}Z`;
}

/** The same ring as straight segments. Small drawings use this to stay light. */
export function ringPolygon(radii: number[], cx: number, cy: number, grow = 0): string {
  const n = radii.length;
  return radii
    .map((radius, k) =>
      pointAt(cx, cy, radius + grow, k, n)
        .map(fixed)
        .join(","),
    )
    .join(" ");
}
