// The road network of the district, in one place, so the drawn roads, the
// buildings and the through traffic always agree.
//
//   - Three parking streets (the simulation): z = STREET_Z, run east-west.
//   - Four cross roads, north-south: x = ±54 (the simulation's ends) and ±120
//     (where simulated cars turn in and out; traffic.ts EDGE).
//   - Four ring roads, east-west, scenery only: z = ±72 and ±118.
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

export const KERB = ROAD_HALF + BAY_DEPTH; // 6.4 m from street centre to kerb
export const WALK = 3; // pavement width along the parking streets
export const CROSS = [-120, -54, 54, 120];
export const CROSS_HALF = 6;
export const RING = [-118, -72, 72, 118];
export const RING_HALF = 5;
export const SIDE = 2.5; // pavement width along cross and ring roads
export const REACH = 260; // roads run this far out, well into the fog

/** Where a north-south road crosses an east-west one: half sizes of the box. */
export type Junction = { x: number; z: number; hx: number; hz: number };
export const junctions: Junction[] = CROSS.flatMap((x) => [
  ...STREET_Z.map((z) => ({ x, z, hx: CROSS_HALF, hz: KERB })),
  ...RING.map((z) => ({ x, z, hx: CROSS_HALF, hz: RING_HALF })),
]);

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
function slab(w: number, h: number, d: number, x: number, z: number) {
  return new THREE.BoxGeometry(w, h, d).translate(x, h / 2, z).toNonIndexed();
}

export function roadGeometry() {
  const asphalt: THREE.BufferGeometry[] = [];
  const lane: THREE.BufferGeometry[] = [];
  const walk: THREE.BufferGeometry[] = [];
  const kerb: THREE.BufferGeometry[] = [];
  const paint: THREE.BufferGeometry[] = [];
  const crossGaps = CROSS.map((x) => [x, CROSS_HALF] as [number, number]);
  const ewGaps = [
    ...STREET_Z.map((z) => [z, KERB] as [number, number]),
    ...RING.map((z) => [z, RING_HALF] as [number, number]),
  ];

  // Parking streets: carriageway, parking lanes, pavements broken at junctions.
  for (const z0 of STREET_Z) {
    asphalt.push(flat(2 * REACH, 2 * ROAD_HALF, 0, 0, z0));
    for (const s of [-1, 1]) {
      lane.push(
        flat(
          2 * REACH,
          BAY_DEPTH,
          0,
          0.005,
          z0 + s * (ROAD_HALF + BAY_DEPTH / 2),
        ),
      );
      for (const [a, b] of pieces(-REACH, REACH, crossGaps)) {
        walk.push(
          slab(b - a, 0.14, WALK, (a + b) / 2, z0 + s * (KERB + WALK / 2)),
        );
        kerb.push(slab(b - a, 0.16, 0.22, (a + b) / 2, z0 + s * (KERB + 0.11)));
      }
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
    }
    for (const [a, b] of pieces(-REACH, REACH, crossGaps))
      for (let x = a + 1.5; x < b - 3; x += 6)
        paint.push(flat(3, 0.14, x + 1.5, 0.012, z0));
    // Zebra crossings at each end of every block.
    for (const cx of CROSS)
      for (const side of [-1, 1])
        for (let k = -3; k <= 3; k++)
          paint.push(flat(2.4, 0.55, cx + side * 8, 0.013, z0 + k * 1.15));
  }

  // Ring roads: plain two-lane roads with pavements.
  for (const z0 of RING) {
    asphalt.push(flat(2 * REACH, 2 * RING_HALF, 0, 0, z0));
    for (const s of [-1, 1])
      for (const [a, b] of pieces(-REACH, REACH, crossGaps)) {
        walk.push(
          slab(b - a, 0.14, SIDE, (a + b) / 2, z0 + s * (RING_HALF + SIDE / 2)),
        );
        kerb.push(
          slab(b - a, 0.16, 0.22, (a + b) / 2, z0 + s * (RING_HALF + 0.11)),
        );
      }
    for (const [a, b] of pieces(-REACH, REACH, crossGaps))
      for (let x = a + 1.5; x < b - 3; x += 6)
        paint.push(flat(3, 0.14, x + 1.5, 0.012, z0));
    for (const cx of CROSS)
      for (const side of [-1, 1])
        for (let k = -3; k <= 3; k++)
          paint.push(flat(2.4, 0.55, cx + side * 8.5, 0.013, z0 + k * 1.15));
  }

  // Cross roads: wider, with pavements broken where each east-west road meets them.
  for (const x0 of CROSS) {
    asphalt.push(flat(2 * CROSS_HALF, 2 * REACH, x0, 0.002, 0));
    for (const s of [-1, 1])
      for (const [a, b] of pieces(-REACH, REACH, ewGaps)) {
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
      }
    for (const [a, b] of pieces(-REACH, REACH, ewGaps))
      for (let z = a + 1.5; z < b - 3; z += 6)
        paint.push(flat(0.14, 3, x0, 0.013, z + 1.5));
    for (const z0 of RING)
      for (const side of [-1, 1])
        for (let k = -4; k <= 4; k++)
          paint.push(flat(0.55, 2.4, x0 + k * 1.15, 0.013, z0 + side * 7.5));
  }
  return { asphalt, lane, walk, kerb, paint };
}
