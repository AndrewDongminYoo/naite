import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRings, pointAtHour, ringPath, ringPolygon, smoothHours } from "../src/rings.ts";

function week(entries: Record<number, number>): number[] {
  const hours = new Array<number>(24).fill(0);
  for (const [hour, count] of Object.entries(entries)) hours[Number(hour)] = count;
  return hours;
}

test("smoothing peaks at the middle of the busy hour and wraps around midnight", () => {
  const smooth = smoothHours(week({ 23: 10 }), 24, 1.25);
  const before = smooth[23] as number;
  const after = smooth[0] as number;
  // Hour 23 is centered at 23.5, so samples 23 and 0 sit the same distance from it.
  assert.ok(Math.abs(before - after) < 1e-9);
  assert.ok(before > (smooth[22] as number));
  assert.ok((smooth[12] as number) < 1e-6);
});

test("every ring lies outside the one before it, at every angle", () => {
  const rings = buildRings([week({ 10: 5 }), week({}), week({ 22: 40, 23: 30 }), week({ 3: 1 })], { outer: 100 });
  for (let w = 1; w < rings.radii.length; w++) {
    const inner = rings.radii[w - 1] as number[];
    const outer = rings.radii[w] as number[];
    for (let k = 0; k < rings.samples; k++) assert.ok((outer[k] as number) > (inner[k] as number));
  }
});

test("the widest point reaches the requested radius and the shape keeps the requested roundness", () => {
  const rings = buildRings([week({ 10: 5 }), week({ 11: 9 }), week({ 10: 7, 12: 2 })], {
    outer: 200,
    core: 10,
    roundness: 0.5,
  });
  assert.ok(Math.abs(rings.outer - 200) < 1e-6);
  assert.ok(Math.abs(rings.inner / rings.outer - 0.5) < 1e-6);
});

test("the section leans toward the hour that held the commits", () => {
  const rings = buildRings([week({ 21: 30 }), week({ 21: 12, 22: 8 })], { outer: 100, samples: 96 });
  const hour = (rings.widest * 24) / rings.samples;
  assert.ok(hour > 21 && hour < 22.5, `widest at ${hour}`);
});

test("a year with no commits is a plain circle", () => {
  const rings = buildRings([week({}), week({})], { outer: 50, core: 5 });
  const last = rings.radii[1] as number[];
  assert.ok(last.every((radius) => Math.abs(radius - 50) < 1e-9));
  const first = rings.radii[0] as number[];
  assert.ok(first.every((radius) => Math.abs(radius - 27.5) < 1e-9));
});

test("an evenly spread week stays round even when a round shape was not requested", () => {
  const even = new Array<number>(24).fill(3);
  const rings = buildRings([even], { outer: 80, roundness: 0.3 });
  assert.ok(rings.inner / rings.outer > 0.99);
});

test("clock positions run clockwise from the top", () => {
  const close = (a: [number, number], b: [number, number]) =>
    assert.ok(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9, `${a} vs ${b}`);
  close(pointAtHour(0, 0, 10, 0), [0, -10]);
  close(pointAtHour(0, 0, 10, 6), [10, 0]);
  close(pointAtHour(0, 0, 10, 12), [0, 10]);
  close(pointAtHour(0, 0, 10, 18), [-10, 0]);
});

test("a ring is drawn as one closed path with a curve per sample", () => {
  const radii = new Array<number>(12).fill(10);
  const path = ringPath(radii, 50, 50);
  assert.ok(path.startsWith("M50 40"));
  assert.ok(path.endsWith("Z"));
  assert.equal(path.split("C").length - 1, 12);
  assert.equal(ringPolygon(radii, 50, 50).split(" ").length, 12);
});
