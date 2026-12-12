// Through traffic on the cross roads and ring roads. Scenery only: these cars
// never park, never touch a sensor and never enter a number. Every driver:
//   - keeps to the left lane and its distance to the car ahead;
//   - stops at red, and at amber when it still can (the same signal plan the
//     simulated cars obey, sim/street/signals.ts);
//   - goes round roundabouts clockwise and gives way to cars already on them;
//   - stops for anything in its path: another car, or a pedestrian.
import type { Car } from "../../sim/street/traffic";
import { noise } from "../../sim/core";
import { light } from "../../sim/street/signals";
import {
  CROSS,
  CROSS_HALF,
  RB,
  REACH,
  RING,
  LANE_W,
  MEDIAN,
  ringHalf,
  BOULEVARD,
  STOP_BACK,
  junctions,
  DRIVES,
  DRIVE_Z,
  cityBays,
  RING_HALF,
} from "./roads";

const SPAN = REACH - 6; // lanes run from -SPAN to SPAN, out in the fog
const CRUISE = 9; // m/s, a little over 30 km/h
const ROUND = 5.5; // m/s on a roundabout
const ACCEL = 2.4;
const DECEL = 6;
const GAP = 8.5; // nose-to-nose distance kept to the car ahead in the lane
const HALF = 2.2; // half a car length
const ARC = Math.PI / 3; // a roundabout arc starts and ends 60° either side

export type Walker = { x: number; z: number };

// A resident's car at a bungalow: arrives along the westbound lane of the outer
// south ring road, signals, turns into the driveway, parks, waits for a gap,
// backs out and drives off; then, out of sight, it comes round again.
type Drive = {
  car: Car;
  phase: "away" | "in" | "parked" | "out" | "leave";
  path: Path;
  s: number;
  until: number; // sim time the phase may end
  dx: number; // driveway x
};
const DRIVE_LANE = DRIVE_Z + ringHalf(DRIVE_Z) / 2; // westbound lane, nearest the bungalows

function bezier(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number],
): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10,
      u = 1 - t;
    out.push([
      u * u * u * a[0] +
        3 * u * u * t * b[0] +
        3 * u * t * t * c[0] +
        t * t * t * d[0],
      u * u * u * a[1] +
        3 * u * u * t * b[1] +
        3 * u * t * t * c[1] +
        t * t * t * d[1],
    ]);
  }
  return out;
}

type Path = { pts: [number, number][]; cum: number[]; len: number };
type Lane = {
  axis: "x" | "z"; // the axis the road runs along
  path: Path;
  stops: { s: number; x: number }[]; // stop lines, and the junction x for its light
  entries: { s: number; x: number; z: number; ex: number; ez: number }[]; // roundabout entries
  round: [number, number][]; // stretches of s that are on a roundabout
  cars: { s: number; i: number; car: Car }[];
};

function poly(pts: [number, number][]): Path {
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(
      cum[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]),
    );
  return { pts, cum, len: cum[cum.length - 1] };
}

export class Ambient {
  readonly cars: Car[] = [];
  private lanes: Lane[] = [];
  private paintSeed = 0;

  constructor(perLane = 5) {
    let id = -1;
    const roads: { axis: "x" | "z"; at: number; half: number }[] = [
      ...CROSS.map((x) => ({ axis: "z" as const, at: x, half: CROSS_HALF })),
      ...RING.map((z) => ({ axis: "x" as const, at: z, half: ringHalf(z) })),
    ];
    for (const road of roads)
      for (const dir of [1, -1] as const)
        for (const w of road.axis === "x" && BOULEVARD.includes(road.at)
          ? [MEDIAN + LANE_W / 2, MEDIAN + 1.5 * LANE_W]
          : [road.half / 2]) {
          const lane = this.lane(road.axis, road.at, w, dir);
          for (let k = 0; k < perLane; k++) {
            const s = ((k + 0.6 * noise(41, id)) / perLane) * lane.path.len;
            const car = this.make(id--);
            lane.cars.push({ s, i: 1, car });
            this.cars.push(car);
          }
          this.lanes.push(lane);
        }
    for (const d of DRIVES) {
      const car = this.make(id--);
      car.paint = 60 + Math.floor(noise(44, d) * 30); // a sedan or SUV
      car.mode = "queued";
      this.drives.push({
        car,
        phase: "away",
        path: poly([
          [0, 0],
          [1, 0],
        ]),
        s: 0,
        until: noise(45, d) * 40,
        dx: d + 3,
      });
      this.cars.push(car);
    }
    // Parked cars in the city's other bays (roads.ts cityBays): they stay put.
    for (const b of cityBays) {
      if (!b.taken) continue;
      const car = this.make(id--);
      car.mode = "parked";
      car.v = 0;
      car.x = car.px = b.x;
      car.z = car.pz = b.z;
      car.heading = car.ph = b.heading;
      this.cars.push(car);
    }
  }
  private drives: Drive[] = [];
  private rbLock = new Map<
    string,
    { id: number; ex: number; ez: number } | null
  >(); // roundabout -> the car joining it now

  private onCircle(o: Car, cx: number, cz: number) {
    return Math.abs(Math.hypot(o.x - cx, o.z - cz) - RB.lane) < 1.8;
  }
  private roundAt(c: Car): [number, number] | null {
    for (const j of junctions)
      if (j.round && this.onCircle(c, j.x, j.z)) return [j.x, j.z];
    return null;
  }

  /**
   * Build one lane. Work in local coordinates: u along the direction of travel,
   * w to the driver's left. India drives on the left, so the lane sits at
   * w = +half/2 and a roundabout is passed with the island on the right.
   */
  private lane(axis: "x" | "z", at: number, w0: number, dir: 1 | -1): Lane {
    const onRoad = junctions.filter((j) =>
      axis === "z" ? j.x === at : j.z === at,
    );
    const centreU = (j: (typeof junctions)[0]) =>
      dir * (axis === "z" ? j.z : j.x);
    // Local (u, w) to world (x, z). Facing +z your left is +x; facing +x it is -z.
    const world = (u: number, w: number): [number, number] =>
      axis === "z" ? [at + dir * w, dir * u] : [dir * u, at - dir * w];
    const local: [number, number][] = [[-SPAN, w0]];
    const rounds = onRoad
      .filter((j) => j.round)
      .map(centreU)
      .sort((a, b) => a - b);
    for (const r of rounds) {
      local.push([r - 16, w0]);
      for (let k = 0; k <= 12; k++) {
        const th = -ARC + (2 * ARC * k) / 12;
        local.push([r + RB.lane * Math.sin(th), RB.lane * Math.cos(th)]);
      }
      local.push([r + 16, w0]);
    }
    local.push([SPAN, w0]);
    const path = poly(local.map(([u, w]) => world(u, w)));
    // s along the path where the local u first reaches a value.
    const sAt = (u: number) => {
      for (let i = 1; i < local.length; i++)
        if (local[i][0] >= u) {
          const f =
            (u - local[i - 1][0]) / (local[i][0] - local[i - 1][0] || 1);
          return path.cum[i - 1] + f * (path.cum[i] - path.cum[i - 1]);
        }
      return path.len;
    };
    const stops = onRoad
      .filter((j) => !j.round)
      .map((j) => ({
        s: sAt(centreU(j) - ((axis === "z" ? j.hz : j.hx) + STOP_BACK)),
        x: j.x,
      }));
    const edge = RB.lane * Math.sin(ARC);
    const entries = onRoad
      .filter((j) => j.round)
      .map((j) => {
        const [ex, ez] = world(centreU(j) - edge, RB.lane * Math.cos(ARC));
        // Wait well outside the circle, so circling cars never meet a waiting nose.
        return { s: sAt(centreU(j) - 13), x: j.x, z: j.z, ex, ez };
      });
    const round = rounds.map(
      (r) => [sAt(r - edge), sAt(r + edge)] as [number, number],
    );
    return { axis, path, stops, entries, round, cars: [] };
  }

  private make(id: number): Car {
    return {
      id,
      paint: Math.floor(noise(42, id) * 997),
      side: 0,
      street: -1,
      dir: 1,
      lane: 0,
      target: null,
      mode: "drive",
      legs: [],
      s: 0,
      v: CRUISE,
      accel: 0,
      x: 0,
      z: 0,
      heading: 0,
      px: 0,
      pz: 0,
      ph: 0,
      dwellUntil: 0,
      loopUntil: 0,
      searches: 0,
      spawnedAt: 0,
      parkedAt: null,
      blinker: 0,
    };
  }

  /** Move every through car by dt seconds of simulated time; t is the sim clock. */
  update(dt: number, t: number, sim: Car[], walkers: Walker[]) {
    if (dt <= 0) return;
    const others = [
      ...sim.filter(
        (c) => c.mode !== "loop" && c.mode !== "parked" && c.mode !== "queued",
      ),
      ...this.cars,
    ];
    const stopIn = (d: number) => Math.sqrt(2 * DECEL * Math.max(0, d));
    // Distance ahead of car c to a point, if the point is in c's path; else -1.
    const ahead = (
      c: Car,
      ox: number,
      oz: number,
      reach: number,
      width: number,
    ) => {
      const hx = Math.cos(c.heading),
        hz = Math.sin(c.heading);
      const dx = ox - c.x,
        dz = oz - c.z;
      const along = dx * hx + dz * hz;
      return along > 0 && along < reach && Math.abs(dx * hz - dz * hx) < width
        ? along
        : -1;
    };

    for (const lane of this.lanes) {
      lane.cars.sort((a, b) => a.s - b.s);
      const n = lane.cars.length;
      lane.cars.forEach((me, k) => {
        const c = me.car;
        const next = lane.cars[(k + 1) % n];
        const gap =
          (next.s - me.s + lane.path.len) % lane.path.len || lane.path.len;
        const onRound = lane.round.some(([a, b]) => me.s > a - 3 && me.s < b);
        let target = Math.min(onRound ? ROUND : CRUISE, stopIn(gap - GAP));
        const front = me.s + HALF;
        for (const st of lane.stops) {
          const d = st.s - front;
          if (d < -3 || d > 45) continue; // overshot while braking: still wait
          const l = light(lane.axis === "z" ? "ns" : "ew", st.x, t);
          if (l === "red" || (l === "amber" && c.v * c.v <= 2 * DECEL * d + 1))
            target = Math.min(target, stopIn(d));
        }
        for (const e of lane.entries) {
          const d = e.s - front;
          if (d < -0.5 || d > 30) continue;
          // One car at a time merges through each entry, and only into a gap:
          // nobody on the circle coming towards it, and room on the circle.
          const key = `${e.x},${e.z}`; // one car joins each roundabout at a time
          const held = this.rbLock.get(key)?.id;
          if (held === c.id) continue;
          const circling = this.cars.filter((o) => this.onCircle(o, e.x, e.z));
          const coming = circling.some((o) => {
            const at = Math.atan2(o.z - e.z, o.x - e.x);
            const to = Math.atan2(e.ez - e.z, e.ex - e.x);
            // Which way round o is going, from its heading.
            const sgn =
              Math.sign(
                -Math.sin(at) * Math.cos(o.heading) +
                  Math.cos(at) * Math.sin(o.heading),
              ) || 1;
            let gap = sgn * (to - at);
            gap = ((gap % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
            return (
              gap < 2.0 ||
              gap > 2 * Math.PI - 0.5 ||
              Math.hypot(o.x - e.ex, o.z - e.ez) < 7 // leaving right where we join
            );
          });
          const free = held === undefined || held === null;
          if (free && !coming && circling.length < 5 && d < 3)
            this.rbLock.set(key, { id: c.id, ex: e.ex, ez: e.ez });
          else target = Math.min(target, stopIn(d));
        }
        // On a roundabout, a driver follows only the cars on the circle:
        // circling traffic has priority over everyone waiting to join.
        const circle = this.roundAt(c);
        for (const o of others) {
          if (o === c) continue;
          if (circle && !this.onCircle(o, circle[0], circle[1])) continue;
          const a = ahead(c, o.x, o.z, 15, 2);
          if (a < 0) continue;
          // Two through cars that each see the other: the lower id goes first.
          if (o.id < 0 && c.id > o.id && ahead(o, c.x, c.z, 15, 2) >= 0)
            continue;
          target = Math.min(target, stopIn(a - 5.4));
        }
        for (const p of walkers) {
          const a = ahead(c, p.x, p.z, 10, 1.6);
          if (a >= 0) target = Math.min(target, stopIn(a - 3.2));
        }
        const v0 = c.v;
        const v =
          target > v0
            ? Math.min(target, v0 + ACCEL * dt)
            : Math.max(target, v0 - DECEL * 1.4 * dt);
        c.accel = (v - v0) / dt;
        c.v = v;
        me.s += v * dt;
        if (me.s >= lane.path.len) {
          me.s -= lane.path.len;
          me.i = 1;
          c.paint = Math.floor(noise(43, this.paintSeed++) * 997);
        }
        // Pose on the path; the heading turns smoothly towards the segment's.
        const { pts, cum } = lane.path;
        while (me.i < cum.length - 1 && cum[me.i] < me.s) me.i++;
        const [ax, az] = pts[me.i - 1],
          [bx, bz] = pts[me.i];
        const f = (me.s - cum[me.i - 1]) / (cum[me.i] - cum[me.i - 1] || 1);
        c.x = c.px = ax + (bx - ax) * f;
        c.z = c.pz = az + (bz - az) * f;
        c.ph = c.heading;
        const h = Math.atan2(bz - az, bx - ax);
        let dh = h - c.heading;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        c.heading += dh * Math.min(1, dt * 8);
      });
    }
    for (const [key, lock] of this.rbLock) {
      if (!lock) continue;
      const [cx, cz] = key.split(",").map(Number);
      const car = this.cars.find((o) => o.id === lock.id);
      if (
        !car ||
        Math.hypot(car.x - cx, car.z - cz) > 24 ||
        (this.onCircle(car, cx, cz) &&
          Math.hypot(car.x - lock.ex, car.z - lock.ez) > 5)
      )
        this.rbLock.set(key, null);
    }
    for (const d of this.drives)
      this.drive(d, dt, t, others, walkers, ahead, stopIn);
  }

  private drive(
    d: Drive,
    dt: number,
    t: number,
    others: Car[],
    walkers: Walker[],
    ahead: (
      c: Car,
      x: number,
      z: number,
      reach: number,
      width: number,
    ) => number,
    stopIn: (d: number) => number,
  ) {
    const c = d.car;
    const L = DRIVE_LANE;
    const start = (phase: Drive["phase"], pts: [number, number][]) => {
      d.phase = phase;
      d.path = poly(pts);
      d.s = 0;
    };
    if (d.phase === "away") {
      c.mode = "queued";
      c.x = c.px = 9999; // out of everyone's way while hidden
      if (t < d.until) return;
      start("in", [
        [SPAN, L],
        [d.dx + 9, L],
        ...bezier([d.dx + 9, L], [d.dx + 3, L], [d.dx, L + 1], [d.dx, L + 5]),
        [d.dx, L + 12.5],
      ]);
      c.v = CRUISE;
      c.heading = c.ph = Math.PI;
    }
    if (d.phase === "parked") {
      c.mode = "parked";
      c.v = 0;
      if (t < d.until) return;
      // Back out only into a clear lane and an empty pavement.
      const clear =
        !others.some(
          (o) =>
            o !== c &&
            Math.abs(o.z - L) < 2.2 &&
            o.x > d.dx - 5 &&
            o.x < d.dx + 40,
        ) &&
        !walkers.some(
          (w) => Math.abs(w.x - d.dx) < 3 && Math.abs(w.z - (L + 4)) < 3,
        );
      if (!clear) return;
      start("out", [
        [d.dx, L + 12.5],
        [d.dx, L + 5],
        ...bezier([d.dx, L + 5], [d.dx, L + 1.5], [d.dx + 2, L], [d.dx + 7, L]),
      ]);
    }
    const reversing = d.phase === "out";
    c.mode = reversing ? "reverse" : "drive";
    const left = d.path.len - d.s;
    const turning = d.phase === "in" && left < 22;
    let target = reversing
      ? 2.2
      : turning
        ? Math.min(CRUISE, 2.5 + left * 0.4)
        : CRUISE;
    if (d.phase === "in" || reversing)
      target = Math.min(target, stopIn(left - 0.1));
    if (!reversing) {
      for (const o of others) {
        if (o === c) continue;
        const a = ahead(c, o.x, o.z, 14, 1.9);
        if (a >= 0) target = Math.min(target, stopIn(a - 5.4));
      }
      for (const p of walkers) {
        const a = ahead(c, p.x, p.z, 9, 1.6);
        if (a >= 0) target = Math.min(target, stopIn(a - 3));
      }
    }
    // Indicate left before turning in.
    c.blinker = d.phase === "in" && left < 45 && left > 12 ? -1 : 0;
    const v0 = c.v;
    c.v =
      target > v0
        ? Math.min(target, v0 + ACCEL * dt)
        : Math.max(target, v0 - DECEL * 1.4 * dt);
    c.accel = (c.v - v0) / dt;
    d.s = Math.min(d.path.len, d.s + c.v * dt);
    const { pts, cum } = d.path;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d.s) i++;
    const [ax, az] = pts[i - 1],
      [bx, bz] = pts[i];
    const f = (d.s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    c.ph = c.heading;
    c.x = c.px = ax + (bx - ax) * f;
    c.z = c.pz = az + (bz - az) * f;
    const h = Math.atan2(bz - az, bx - ax) + (reversing ? Math.PI : 0);
    let dh = h - c.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    c.heading += dh * Math.min(1, dt * 8);
    if (d.path.len - d.s > 0.25) return; // arrived (stopping leaves a few cm to go)
    if (d.phase === "in") {
      d.phase = "parked";
      d.until = t + 25 + noise(46, d.dx, Math.floor(t)) * 40;
    } else if (d.phase === "out") {
      start("leave", [
        [d.dx + 7, L],
        [-SPAN, L],
      ]);
    } else if (d.phase === "leave") {
      d.phase = "away";
      d.until = t + 10 + noise(47, d.dx, Math.floor(t)) * 25;
    }
  }
}
