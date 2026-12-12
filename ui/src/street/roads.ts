// The road network of the district, in one place, so the drawn roads, the
// buildings, the traffic and the pedestrians always agree.
//
//   - Three parking streets (the simulation): z = STREET_Z, run east-west.
//   - Four cross roads, north-south: x = ±54 (the simulation's ends) and ±120
//     (where simulated cars turn in and out; traffic.ts EDGE). They have a
//     raised median with a hedge.
//   - Four ring roads, east-west, scenery only: z = ±72 and ±118.
//   - Roundabouts where the outer cross roads meet the inner ring roads; every
//     other junction has traffic lights (sim/street/signals.ts).
// Every road runs on into the fog, so no road ends in a field.
import * as THREE from "three";
import {
  BAY_DEPTH,
  BAY_LEN,
  END_X,
  PER_SIDE,
  ROAD_HALF,
  STREET_Z,
} from "../../sim/street/mesh";
import { SIGNAL_X, STOP_BACK } from "../../sim/street/signals";
import { noise } from "../../sim/core";

export const KERB = ROAD_HALF + BAY_DEPTH; // 6.4 m from street centre to kerb
export const WALK = 3; // pavement width along the parking streets
export const CROSS = SIGNAL_X;
export const CROSS_HALF = 6;
export const RING = [-118, -72, 72, 118];
export const RING_HALF = 5;
// The inner ring roads are four-lane boulevards: two lanes each way either side
// of a planted median that carries the street lights.
export const BOULEVARD = [-72, 72];
export const MEDIAN = 0.8; // half width of the median
export const LANE_W = 3.8; // one boulevard lane
// The outer ring roads are ordinary streets with a parking lane each side.
export const PARK_RINGS = [-118, 118];
export const ringHalf = (z: number) =>
  BOULEVARD.includes(z)
    ? MEDIAN + 2 * LANE_W - 0.1
    : PARK_RINGS.includes(z)
      ? RING_HALF + BAY_DEPTH
      : RING_HALF;
export const SIDE = 2.5; // pavement width along cross and ring roads
// Bungalows with driveways face the outer south ring road; a resident's car
// pulls in and backs out at each (ambient.ts, city.ts).
export const DRIVES = [-160, -87, -25, 25, 87, 160];
export const DRIVE_Z = 118;
export const REACH = 260; // roads run this far out, well into the fog
export const RB = { out: 11, island: 6, lane: 8.5, clear: 12.5 }; // roundabout radii
export { STOP_BACK };

/** Where a north-south road crosses an east-west one: half sizes of the box. */
export type Junction = {
  x: number;
  z: number;
  hx: number;
  hz: number;
  round: boolean; // a roundabout instead of lights
};
export const junctions: Junction[] = CROSS.flatMap((x) => [
  ...STREET_Z.map((z) => ({ x, z, hx: CROSS_HALF, hz: KERB, round: false })),
  ...RING.map((z) => ({
    x,
    z,
    hx: CROSS_HALF,
    hz: ringHalf(z),
    round: Math.abs(x) === 120 && Math.abs(z) === 72,
  })),
]);
export const roundabouts = junctions.filter((j) => j.round);
export const signalled = junctions.filter((j) => !j.round);

/** Pieces of [a, b] left after cutting out each gap [c - h, c + h]. */
export function pieces(a: number, b: number, gaps: [number, number][]) {
  const out: [number, number][] = [];
  let x = a;
  for (const [c, h] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (c - h > x) out.push([x, Math.min(b, c - h)]);
    x = Math.max(x, c + h);
  }
  if (x < b) out.push([x, b]);
  return out;
}

function flat(w: number, d: number, x: number, y: number, z: number) {
  return new THREE.PlaneGeometry(w, d)
    .rotateX(-Math.PI / 2)
    .translate(x, y, z)
    .toNonIndexed();
}
function slab(w: number, h: number, d: number, x: number, z: number, y = 0) {
  return new THREE.BoxGeometry(w, h, d)
    .translate(x, y + h / 2, z)
    .toNonIndexed();
}

export function roadGeometry() {
  const asphalt: THREE.BufferGeometry[] = [];
  const lane: THREE.BufferGeometry[] = [];
  const walk: THREE.BufferGeometry[] = [];
  const kerb: THREE.BufferGeometry[] = [];
  const paint: THREE.BufferGeometry[] = [];
  const hedge: THREE.BufferGeometry[] = [];
  const grass: THREE.BufferGeometry[] = [];

  // Gaps an east-west road leaves at each cross road, and the other way round.
  const along = (j: Junction, ew: boolean) =>
    [ew ? j.x : j.z, j.round ? RB.clear : ew ? j.hx : j.hz] as [number, number];
  const ewGapsAt = (z: number) =>
    junctions.filter((j) => j.z === z).map((j) => along(j, true));
  const nsGapsAt = (x: number) =>
    junctions.filter((j) => j.x === x).map((j) => along(j, false));
  // Painted lines also stop short of each zebra and stop line.
  const wide = (g: [number, number][]) =>
    g.map(([c, h]) => [c, h + STOP_BACK] as [number, number]);

  // ---- east-west: parking streets and ring roads ----
  for (const z0 of [...STREET_Z, ...RING]) {
    const street = STREET_Z.includes(z0);
    const half = street ? ROAD_HALF : ringHalf(z0);
    const walkW = street ? WALK : SIDE;
    const edge = street ? KERB : ringHalf(z0);
    const gaps = ewGapsAt(z0);
    asphalt.push(flat(2 * REACH, 2 * half, 0, 0, z0));
    for (const s of [-1, 1]) {
      if (PARK_RINGS.includes(z0))
        lane.push(
          flat(2 * REACH, BAY_DEPTH, 0, 0.005, z0 + s * (half - BAY_DEPTH / 2)),
        );
      if (street)
        lane.push(
          flat(
            2 * REACH,
            BAY_DEPTH,
            0,
            0.005,
            z0 + s * (ROAD_HALF + BAY_DEPTH / 2),
          ),
        );
      for (const [a, b] of pieces(-REACH, REACH, gaps)) {
        walk.push(
          slab(b - a, 0.14, walkW, (a + b) / 2, z0 + s * (edge + walkW / 2)),
        );
        kerb.push(slab(b - a, 0.16, 0.22, (a + b) / 2, z0 + s * (edge + 0.11)));
      }
      if (street) {
        // Parking lane edge and bay dividers, only where the bays are.
        paint.push(flat(2 * END_X, 0.12, 0, 0.012, z0 + s * ROAD_HALF));
        for (let k = 0; k <= PER_SIDE; k++)
          paint.push(
            flat(
              0.12,
              BAY_DEPTH - 0.3,
              -END_X + k * BAY_LEN,
              0.012,
              z0 + s * (ROAD_HALF + BAY_DEPTH / 2 + 0.15),
            ),
          );
      } else
        for (const [a, b] of pieces(-REACH, REACH, gaps))
          paint.push(
            flat(
              b - a,
              0.12,
              (a + b) / 2,
              0.012,
              z0 +
                s * (PARK_RINGS.includes(z0) ? half - BAY_DEPTH : half - 0.35),
            ),
          );
    }
    for (const [a, b] of pieces(-REACH, REACH, wide(gaps)))
      if (street)
        // Dashed centre line: the lane divider of a street you may cross to park.
        for (let x = a + 1.5; x < b - 3; x += 6)
          paint.push(flat(3, 0.14, x + 1.5, 0.012, z0));
      else if (BOULEVARD.includes(z0)) {
        // Raised, planted median; dashed line between the two lanes each way.
        if (b - a > 4) {
          kerb.push(slab(b - a - 1, 0.2, 2 * MEDIAN, (a + b) / 2, z0));
          grass.push(
            flat(b - a - 1.4, 2 * MEDIAN - 0.3, (a + b) / 2, 0.21, z0),
          );
        }
        for (const s of [-1, 1])
          for (let x = a + 1.5; x < b - 3; x += 6)
            paint.push(
              flat(3, 0.14, x + 1.5, 0.012, z0 + s * (MEDIAN + LANE_W)),
            );
      } else
        // Double solid centre line: no overtaking on the ring roads.
        for (const dz of [-0.16, 0.16])
          paint.push(flat(b - a, 0.1, (a + b) / 2, 0.012, z0 + dz));
  }

  // ---- north-south: cross roads with a raised, planted median ----
  for (const x0 of CROSS) {
    const gaps = nsGapsAt(x0);
    asphalt.push(flat(2 * CROSS_HALF, 2 * REACH, x0, 0.002, 0));
    for (const s of [-1, 1])
      for (const [a, b] of pieces(-REACH, REACH, gaps)) {
        walk.push(
          slab(
            SIDE,
            0.14,
            b - a,
            x0 + s * (CROSS_HALF + SIDE / 2),
            (a + b) / 2,
          ),
        );
        kerb.push(
          slab(0.22, 0.16, b - a, x0 + s * (CROSS_HALF + 0.11), (a + b) / 2),
        );
        paint.push(
          flat(0.12, b - a, x0 + s * (CROSS_HALF - 0.35), 0.013, (a + b) / 2),
        );
      }
    for (const [a, b] of pieces(-REACH, REACH, wide(gaps))) {
      if (b - a < 4) continue;
      kerb.push(slab(0.9, 0.18, b - a - 1, x0, (a + b) / 2));
      hedge.push(slab(0.5, 0.5, b - a - 2, x0, (a + b) / 2, 0.18));
    }
  }

  // ---- signalled junctions: zebras and stop lines on every approach ----
  for (const j of signalled) {
    const ewHalf = STREET_Z.includes(j.z) ? ROAD_HALF : ringHalf(j.z);
    for (const side of [-1, 1]) {
      // Zebra across the east-west road, just outside the junction box.
      for (let k = -5; k <= 5; k++)
        if (Math.abs(k * 1.15) < j.hz - 0.4)
          paint.push(
            flat(2.4, 0.55, j.x + side * (j.hx + 1.8), 0.013, j.z + k * 1.15),
          );
      // Zebra across the cross road.
      for (let k = -4; k <= 4; k++)
        paint.push(
          flat(0.55, 2.4, j.x + k * 1.15, 0.013, j.z + side * (j.hz + 1.8)),
        );
      // Stop lines, on the approaching lane only (traffic keeps left).
      paint.push(
        flat(
          0.4,
          ewHalf,
          j.x + side * (j.hx + STOP_BACK),
          0.014,
          j.z + side * (ewHalf / 2),
        ),
        flat(
          CROSS_HALF,
          0.4,
          j.x - side * (CROSS_HALF / 2),
          0.014,
          j.z + side * (j.hz + STOP_BACK),
        ),
      );
    }
  }

  // ---- roundabouts: a circle of road round a planted island ----
  for (const j of roundabouts) {
    asphalt.push(
      new THREE.CircleGeometry(RB.out, 56)
        .rotateX(-Math.PI / 2)
        .translate(j.x, 0.004, j.z)
        .toNonIndexed(),
    );
    kerb.push(
      new THREE.CylinderGeometry(RB.island, RB.island, 0.22, 48)
        .translate(j.x, 0.11, j.z)
        .toNonIndexed(),
    );
    grass.push(
      new THREE.CircleGeometry(RB.island - 0.4, 48)
        .rotateX(-Math.PI / 2)
        .translate(j.x, 0.23, j.z)
        .toNonIndexed(),
    );
    // Give-way line where each road enters the circle.
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      for (let k = 0; k < 5; k++) {
        const off = k * 1.1 + 0.6; // dashes across the entry lane
        const ex = j.x + dx * RB.out + (dz ? dz * off : 0);
        const ez = j.z + dz * RB.out + (dx ? -dx * off : 0);
        paint.push(flat(dx ? 0.3 : 0.6, dx ? 0.6 : 0.3, ex, 0.014, ez));
      }
  }
  // Bay lines for the city's parking outside the district.
  for (const b of cityBays)
    for (const dx of [-BAY_LEN / 2, BAY_LEN / 2])
      paint.push(flat(0.12, BAY_DEPTH - 0.3, b.x + dx, 0.012, b.z));
  return { asphalt, lane, walk, kerb, paint, hedge, grass };
}

/**
 * Parking bays with in-ground sensors across the rest of the city: both kerbs
 * of the outer ring roads and of the parking streets outside the simulated
 * district. Scenery: about 40% hold a parked car, and their sensors are drawn
 * joined to the city backbone (backbone.ts). None of it enters a number.
 */
export type CityBay = { x: number; z: number; heading: number; taken: boolean };
export const cityBays: CityBay[] = (() => {
  const out: CityBay[] = [];
  const crossGaps = CROSS.map(
    (x) => [x, CROSS_HALF + SIDE + 4] as [number, number],
  );
  const rows: { z0: number; off: number; gaps: [number, number][] }[] = [
    ...STREET_Z.map((z0) => ({
      z0,
      off: ROAD_HALF + BAY_DEPTH / 2,
      gaps: [...crossGaps, [0, END_X + 14] as [number, number]],
    })),
    ...PARK_RINGS.map((z0) => ({
      z0,
      off: ringHalf(z0) - BAY_DEPTH / 2,
      gaps: crossGaps,
    })),
  ];
  for (const r of rows)
    for (const s of [-1, 1]) {
      const z = r.z0 + s * r.off;
      // Keep driveways clear on the bungalow side of the south ring road.
      const gaps: [number, number][] =
        r.z0 === DRIVE_Z && s === 1
          ? [...r.gaps, ...DRIVES.map((d) => [d + 3, 5] as [number, number])]
          : r.gaps;
      for (const [a, b] of pieces(-230, 230, gaps))
        for (let x = a + BAY_LEN / 2; x + BAY_LEN / 2 <= b; x += BAY_LEN)
          out.push({
            x,
            z,
            // Traffic keeps left: north-kerb cars face east, south-kerb cars west.
            heading: s < 0 ? 0 : Math.PI,
            taken: noise(120, Math.round(x * 10), Math.round(z * 10)) < 0.4,
          });
    }
  return out;
})();
