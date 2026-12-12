// Through traffic on the cross roads and ring roads. Scenery only: these cars
// never park, never touch a sensor and never enter a number. They keep to their
// lane, keep their distance, and give way at junctions:
//   - everyone gives way to a simulated car in or entering a junction;
//   - ring-road cars also give way to cross-road cars about to cross.
import type { Car } from "../../sim/street/traffic";
import { noise } from "../../sim/street/core";
import {
  CROSS,
  CROSS_HALF,
  REACH,
  RING,
  RING_HALF,
  junctions,
  type Junction,
} from "./roads";

const SPAN = REACH - 6; // cars loop from -SPAN to SPAN, out in the fog
const CRUISE = 9; // m/s, a little over 30 km/h
const ACCEL = 2.4;
const DECEL = 6;
const GAP = 9; // nose-to-nose distance kept to the car ahead
const HALF = 2.2; // half a car length
const LOOK = 16; // how far ahead a driver watches for a junction

type Lane = {
  axis: "x" | "z"; // the direction the lane runs in
  at: number; // lane centre on the other axis
  dir: 1 | -1;
  stops: Junction[]; // junctions along this lane
  cars: { s: number; car: Car }[];
};

export class Ambient {
  readonly cars: Car[] = [];
  private lanes: Lane[] = [];
  private paintSeed = 0;

  constructor(perLane = 5) {
    let id = -1;
    const lanes: Omit<Lane, "cars">[] = [];
    // India drives on the left. Facing +z your left is +x; facing +x it is -z.
    for (const x of CROSS)
      for (const dir of [1, -1] as const)
        lanes.push({
          axis: "z",
          at: x + dir * (CROSS_HALF / 2),
          dir,
          stops: junctions.filter((j) => j.x === x),
        });
    for (const z of RING)
      for (const dir of [1, -1] as const)
        lanes.push({
          axis: "x",
          at: z - dir * (RING_HALF / 2),
          dir,
          stops: junctions.filter((j) => j.z === z),
        });
    for (const l of lanes) {
      const lane: Lane = { ...l, cars: [] };
      for (let k = 0; k < perLane; k++) {
        const s = -SPAN + ((k + 0.6 * noise(41, id)) / perLane) * 2 * SPAN;
        const car = this.make(id--, lane);
        lane.cars.push({ s, car });
        this.cars.push(car);
      }
      this.lanes.push(lane);
    }
  }

  private make(id: number, lane: Lane): Car {
    const heading =
      lane.axis === "z"
        ? (lane.dir * Math.PI) / 2
        : lane.dir === 1
          ? 0
          : Math.PI;
    return {
      id,
      paint: Math.floor(noise(42, id) * 997),
      side: 0,
      street: -1,
      dir: lane.dir,
      lane: 0,
      target: null,
      mode: "drive",
      legs: [],
      s: 0,
      v: CRUISE,
      accel: 0,
      x: 0,
      z: 0,
      heading,
      px: 0,
      pz: 0,
      ph: heading,
      dwellUntil: 0,
      loopUntil: 0,
      searches: 0,
      spawnedAt: 0,
      parkedAt: null,
      blinker: 0,
    };
  }

  /** Move every through car by dt seconds of simulated time. */
  update(dt: number, sim: Car[]) {
    if (dt <= 0) return;
    const moving = sim.filter((c) => c.mode !== "parked" && c.mode !== "loop");
    const crossCars = this.cars.filter((c) => c.heading % Math.PI !== 0);
    const ringCars = this.cars.filter((c) => c.heading % Math.PI === 0);
    const inside = (c: Car, j: Junction, pad: number, padAlong = pad) =>
      Math.abs(c.x - j.x) < j.hx + pad && Math.abs(c.z - j.z) < j.hz + padAlong;
    const busy = (lane: Lane, j: Junction) =>
      // Simulated cars run east-west: watch a little further along x for them.
      moving.some((c) => inside(c, j, 5, 0)) ||
      (lane.axis === "z"
        ? ringCars.some((c) => inside(c, j, HALF))
        : crossCars.some((c) => inside(c, j, 0, LOOK)));

    for (const lane of this.lanes) {
      lane.cars.sort((a, b) => a.s - b.s);
      const n = lane.cars.length;
      lane.cars.forEach((me, i) => {
        const ahead = lane.cars[(i + 1) % n];
        const gap = (ahead.s - me.s + 2 * SPAN) % (2 * SPAN) || 2 * SPAN;
        // Fastest speed that still lets the car stop in time for each hazard.
        const stopIn = (d: number) => Math.sqrt(2 * DECEL * Math.max(0, d));
        let target = Math.min(CRUISE, stopIn(gap - GAP));
        const pos = lane.dir * me.s; // position along the lane's axis
        for (const j of lane.stops) {
          const centre = lane.axis === "z" ? j.z : j.x;
          const half = lane.axis === "z" ? j.hz : j.hx;
          const toBox =
            lane.dir === 1
              ? centre - half - (pos + HALF)
              : pos - HALF - (centre + half);
          if (toBox > -0.5 && toBox < LOOK && busy(lane, j))
            target = Math.min(target, stopIn(toBox - 0.5));
        }
        const v0 = me.car.v;
        const v =
          target > v0
            ? Math.min(target, v0 + ACCEL * dt)
            : Math.max(target, v0 - DECEL * 1.4 * dt);
        me.car.accel = (v - v0) / dt;
        me.car.v = v;
        me.s += v * dt;
        if (me.s > SPAN) {
          me.s -= 2 * SPAN;
          me.car.paint = Math.floor(noise(43, this.paintSeed++) * 997);
        }
        const c = me.car;
        const along = lane.dir * me.s;
        c.x = c.px = lane.axis === "z" ? lane.at : along;
        c.z = c.pz = lane.axis === "z" ? along : lane.at;
      });
    }
  }
}
