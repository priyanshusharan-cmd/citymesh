// Through traffic on the two cross roads. Scenery only: these cars never park,
// never touch a sensor and never enter a number. They give the district a
// pulse, keep their distance, and yield to the simulated cars at each junction.
import type { Car } from "../../sim/street/traffic";
import { CROSS_X, STREET_Z } from "../../sim/street/mesh";
import { noise } from "../../sim/street/core";

const SPAN = 112; // lanes run from -SPAN to SPAN along z, into the fog
const CRUISE = 9; // m/s, a little over 30 km/h
const ACCEL = 2.4;
const DECEL = 6;
const GAP = 9; // nose-to-nose distance kept to the car ahead
const HALF = 2.2; // half a car length
const BOX = 6.6; // a junction reaches this far either side of a street's centre line

type Lane = { x: number; dir: 1 | -1; cars: { s: number; car: Car }[] };

export class Ambient {
  readonly cars: Car[] = [];
  private lanes: Lane[] = [];
  private paintSeed = 0;

  constructor(perLane = 4) {
    let id = -1;
    for (const road of [-CROSS_X, CROSS_X])
      for (const dir of [1, -1] as const) {
        // India drives on the left: northbound and southbound keep to their own left.
        const lane: Lane = { x: road + (dir === 1 ? 2 : -2), dir, cars: [] };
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
    const heading = (lane.dir * Math.PI) / 2;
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
      x: lane.x,
      z: 0,
      heading,
      px: lane.x,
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
    // A junction is busy while a simulated car is in it or about to enter it.
    const busy = (x: number, z0: number) =>
      sim.some(
        (c) =>
          c.mode !== "parked" &&
          c.mode !== "loop" &&
          Math.abs(c.x - x) < 11 &&
          Math.abs(c.z - z0) < BOX,
      );
    for (const lane of this.lanes) {
      lane.cars.sort((a, b) => a.s - b.s);
      const n = lane.cars.length;
      lane.cars.forEach((me, i) => {
        const ahead = lane.cars[(i + 1) % n];
        const gap = (ahead.s - me.s + 2 * SPAN) % (2 * SPAN) || 2 * SPAN;
        // Fastest speed that still lets the car stop in time for each hazard.
        const stopIn = (d: number) => Math.sqrt(2 * DECEL * Math.max(0, d));
        let target = Math.min(CRUISE, stopIn(gap - GAP));
        const z = lane.dir * me.s;
        for (const z0 of STREET_Z) {
          const toBox =
            lane.dir === 1 ? z0 - BOX - (z + HALF) : z - HALF - (z0 + BOX);
          if (toBox > -0.5 && toBox < 16 && busy(lane.x, z0))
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
        c.x = c.px = lane.x;
        c.z = c.pz = lane.dir * me.s;
      });
    }
  }
}
