// Cars on the street: drive in the lane, parallel-park, wait, pull out, leave.
// Pure kinematics with a fixed step, so the browser and the headless sweep
// produce exactly the same arrivals and departures for a seed.
import { noise } from "../core";
import { bays, bayOf, LANE_OFFSET, STREET_Z, PER_SIDE, bayId } from "./mesh";
import { SIGNAL_X, STOP_BACK, light } from "./signals";

type Pt = [number, number];
export type Path = { pts: Pt[]; cum: number[]; len: number };
type Leg = { path: Path; reverse: boolean; stop: boolean; vmax: number };

export type CarMode =
  | "drive" // in the lane, heading for a bay or the far end
  | "reverse" // backing into the bay
  | "parked"
  | "waiting" // indicator on, waiting for a gap to pull out
  | "pullout" // leaving the bay
  | "loop" // off screen, driving round the block to try another street
  | "queued"; // off screen at the entry, waiting for a green and a clear lane

export type Car = {
  id: number;
  paint: number; // index into the renderer's palette
  side: 0 | 1;
  street: number;
  dir: 1 | -1;
  lane: number;
  target: number | null; // bay this car is heading for
  mode: CarMode;
  legs: Leg[];
  s: number; // distance along the current leg
  v: number; // speed along the leg, m/s, always >= 0
  accel: number;
  x: number;
  z: number;
  heading: number; // radians, 0 = facing +x
  px: number; // previous step pose, for render interpolation
  pz: number;
  ph: number;
  dwellUntil: number;
  loopUntil: number;
  searches: number; // streets tried without finding a bay
  spawnedAt: number;
  parkedAt: number | null;
  blinker: -1 | 0 | 1;
};

export const LENGTH = 4.4;
const CRUISE = 8.3; // 30 km/h
const REVERSE = 1.7;
const ACCEL = 2.2;
const DECEL = 4.5;
const EDGE = 120; // cars turn in from, and out to, the outer cross roads here
const LOOP_TIME = 14; // seconds to go round the block
const MAX_TRIES = 3;
const JUNCTION_HALF = 6; // half the width of a cross road

function poly(pts: Pt[]): Path {
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(
      cum[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]),
    );
  return { pts, cum, len: cum[cum.length - 1] };
}
const line = (a: Pt, b: Pt) => poly([a, b]);
function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 28): Path {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      u = 1 - t;
    const a = u * u * u,
      b = 3 * u * u * t,
      c = 3 * u * t * t,
      d = t * t * t;
    pts.push([
      a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
      a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
    ]);
  }
  return poly(pts);
}
function at(path: Path, s: number) {
  const d = Math.max(0, Math.min(path.len, s));
  let i = 1;
  while (i < path.cum.length - 1 && path.cum[i] < d) i++;
  const [ax, az] = path.pts[i - 1],
    [bx, bz] = path.pts[i];
  const seg = path.cum[i] - path.cum[i - 1] || 1;
  const f = (d - path.cum[i - 1]) / seg;
  return {
    x: ax + (bx - ax) * f,
    z: az + (bz - az) * f,
    hx: bx - ax,
    hz: bz - az,
  };
}

// A parked car sits on the bay centre facing the lane's direction. The approach
// stops 6 m past the bay, then backs in on an S-curve: the classic kerb move.
function parkLegs(car: Car, bay: number): Leg[] {
  const b = bays[bay];
  const stopX = b.x + b.dir * 6.2;
  return [
    {
      path: line([car.x, car.z], [stopX, b.lane]),
      reverse: false,
      stop: true,
      vmax: CRUISE,
    },
    {
      path: bezier(
        [stopX, b.lane],
        [b.x + b.dir * 3.2, b.lane],
        [b.x + b.dir * 2.4, b.z],
        [b.x, b.z],
      ),
      reverse: true,
      stop: true,
      vmax: REVERSE,
    },
  ];
}
function throughLeg(car: Car): Leg {
  return {
    path: line([car.x, car.z], [car.dir * EDGE, car.lane]),
    reverse: false,
    stop: false,
    vmax: CRUISE,
  };
}
function pulloutLegs(car: Car): Leg[] {
  const b = bays[car.target!];
  return [
    {
      path: bezier(
        [b.x, b.z],
        [b.x + b.dir * 2.6, b.z],
        [b.x + b.dir * 3.6, b.lane],
        [b.x + b.dir * 7.5, b.lane],
      ),
      reverse: false,
      stop: false,
      vmax: 3.2,
    },
    {
      path: line([b.x + b.dir * 7.5, b.lane], [b.dir * EDGE, b.lane]),
      reverse: false,
      stop: false,
      vmax: CRUISE,
    },
  ];
}

export type KerbChoice = (car: Car) => { street: number; side: 0 | 1 };
export type Occupancy = (bay: number, taken: boolean, t: number) => void;

export class Traffic {
  cars: Car[] = [];
  occupied: boolean[] = bays.map(() => false); // ground truth, never read by the estimator
  reserved: (number | null)[] = bays.map(() => null);
  closed = new Set<number>(); // bays coned off for roadwork
  next = 0;
  parkedCount = 0;
  gaveUp = 0;
  searchSeconds = 0; // total time drivers spent searching
  parkedTrips = 0;
  constructor(
    private seed: number,
    private choose: KerbChoice,
    private onChange: Occupancy,
  ) {}

  // Fill the kerbs to the starting occupancy, with staggered departure times.
  prefill(share: number, now: number, dwell: (k: number) => number) {
    for (const b of bays) {
      if (noise(this.seed, 7, b.id) >= share) continue;
      const car = this.make(b.street, b.side, now);
      car.x = car.px = b.x;
      car.z = car.pz = b.z;
      car.target = b.id;
      car.mode = "parked";
      car.parkedAt = now;
      car.dwellUntil = now + dwell(b.id) * noise(this.seed, 8, b.id);
      this.reserved[b.id] = car.id;
      this.occupied[b.id] = true;
      this.parkedCount++;
      this.cars.push(car);
    }
  }

  private make(street: number, side: 0 | 1, now: number): Car {
    const dir = side === 0 ? 1 : -1;
    const lane = STREET_Z[street] + (side === 0 ? -1 : 1) * LANE_OFFSET;
    const id = this.next++;
    const x = -dir * EDGE;
    return {
      id,
      paint: Math.floor(noise(this.seed, 5, id) * 1000),
      side,
      street,
      dir,
      lane,
      target: null,
      mode: "drive",
      legs: [],
      s: 0,
      v: CRUISE * 0.8,
      accel: 0,
      x,
      z: lane,
      heading: dir === 1 ? 0 : Math.PI,
      px: x,
      pz: lane,
      ph: dir === 1 ? 0 : Math.PI,
      dwellUntil: 0,
      loopUntil: 0,
      searches: 0,
      spawnedAt: now,
      parkedAt: null,
      blinker: 0,
    };
  }

  // The driver can see free kerb space once on the street: they take the first
  // free, unreserved bay ahead. If there is none they drive through and loop.
  private enter(car: Car, street: number, side: 0 | 1, wanted?: number) {
    const dir = side === 0 ? 1 : -1;
    car.street = street;
    car.side = side;
    car.dir = dir;
    car.lane = STREET_Z[street] + (side === 0 ? -1 : 1) * LANE_OFFSET;
    car.x = car.px = -dir * EDGE;
    car.z = car.pz = car.lane;
    car.heading = car.ph = dir === 1 ? 0 : Math.PI;
    // Turn in only on a green with room in the lane (step), never into a busy junction.
    car.mode = "queued";
    car.s = 0;
    let target: number | null = null;
    if (wanted !== undefined && this.free(wanted)) target = wanted;
    else
      for (let i = 0; i < PER_SIDE && target === null; i++) {
        const k = dir === 1 ? i : PER_SIDE - 1 - i;
        const id = bayId(street, side, k);
        if (this.free(id)) target = id;
      }
    car.target = target;
    if (target !== null) {
      this.reserved[target] = car.id;
      car.legs = parkLegs(car, target);
    } else {
      car.searches++;
      car.legs = [throughLeg(car)];
    }
  }

  free(id: number) {
    return (
      !this.occupied[id] && this.reserved[id] === null && !this.closed.has(id)
    );
  }

  spawn(now: number, wanted?: number) {
    const car = this.make(0, 0, now);
    if (wanted !== undefined) {
      const b = bayOf(wanted);
      this.enter(car, b.street, b.side, wanted);
    } else {
      const pick = this.choose(car);
      this.enter(car, pick.street, pick.side);
    }
    this.cars.push(car);
    return car;
  }

  leave(id: number, now: number) {
    const car = this.cars.find((c) => c.target === id && c.mode === "parked");
    if (car) car.dwellUntil = now;
  }

  moving() {
    return this.cars.filter((c) => c.mode !== "parked").length;
  }

  private inLane(c: Car) {
    return (
      c.mode !== "parked" &&
      c.mode !== "loop" &&
      c.mode !== "queued" &&
      Math.abs(c.z - c.lane) < 1.3
    );
  }

  // Gap to the nearest car ahead in the same lane, and whether that car is
  // manoeuvring (so followers hang back further and leave it room to reverse).
  private leader(car: Car) {
    let gap = Infinity,
      busy = false;
    const p = car.x * car.dir;
    for (const o of this.cars) {
      if (o === car || o.lane !== car.lane || !this.inLane(o)) continue;
      const q = o.x * car.dir;
      if (q <= p) continue;
      const g = q - p - LENGTH;
      if (g < gap) {
        gap = g;
        busy =
          o.mode === "reverse" ||
          o.mode === "pullout" ||
          (o.mode === "drive" &&
            o.target !== null &&
            o.legs.length === 2 &&
            o.v < 2);
      }
    }
    return { gap, busy };
  }

  // Fastest speed that lets the car stop at the next red (or an amber it can
  // still stop for). Cars already over the stop line carry on and clear the junction.
  // A car also waits at a green if the car ahead would leave it stuck inside the
  // junction: nobody blocks the box.
  private signal(car: Car, now: number, gap: number) {
    let limit = Infinity;
    const front = car.x * car.dir + LENGTH / 2;
    for (const jx of SIGNAL_X) {
      const d = jx * car.dir - (JUNCTION_HALF + STOP_BACK) - front;
      // Up to 3 m over the line still counts as "at the line": a car that
      // overshoots while braking waits there rather than running the red.
      if (d < -3 || d > 45) continue;
      const l = light("ew", jx, now);
      // A slow car (pulling out, creeping in a queue) would not clear the box
      // before the cross traffic's green, so it treats amber as red.
      const canStop =
        car.v < 5 || car.v * car.v <= 2 * DECEL * Math.max(0, d) + 1;
      const exitRoom = 2 * (JUNCTION_HALF + STOP_BACK) + LENGTH + 1.5;
      const blocked = gap - d < exitRoom;
      if (l === "red" || ((l === "amber" || blocked) && canStop))
        limit = Math.min(limit, Math.sqrt(2 * DECEL * Math.max(0, d)));
    }
    return limit;
  }

  private clearToPullOut(car: Car) {
    const b = bays[car.target!];
    const p = b.x * b.dir;
    return !this.cars.some((o) => {
      if (o === car || o.lane !== b.lane || !this.inLane(o)) return false;
      const q = o.x * b.dir;
      return q > p - 16 && q < p + 9;
    });
  }

  step(now: number, dt: number) {
    for (const car of this.cars) {
      car.px = car.x;
      car.pz = car.z;
      car.ph = car.heading;
      if (car.mode === "queued") {
        const roomy = !this.cars.some(
          (o) =>
            o !== car &&
            this.inLane(o) &&
            o.lane === car.lane &&
            Math.abs(o.x - car.x) < 16,
        );
        if (roomy && light("ew", car.x, now) === "green") {
          car.mode = "drive";
          car.v = CRUISE * 0.6;
        }
        continue;
      }
      if (car.mode === "loop") {
        if (now >= car.loopUntil) {
          const pick = this.choose(car);
          this.enter(car, pick.street, pick.side);
        }
        continue;
      }
      if (car.mode === "parked") {
        car.accel = 0;
        if (now >= car.dwellUntil) {
          car.mode = "waiting";
          car.blinker = car.dir === 1 ? 1 : -1;
        }
        continue;
      }
      if (car.mode === "waiting") {
        if (this.clearToPullOut(car)) {
          // The bay is free the moment the car starts to move out.
          const bay = car.target!;
          this.occupied[bay] = false;
          this.reserved[bay] = null;
          this.parkedCount--;
          this.onChange(bay, false, now);
          car.mode = "pullout";
          car.legs = pulloutLegs(car);
          car.s = 0;
          car.v = 0;
        }
        continue;
      }
      const leg = car.legs[0];
      let target = leg.vmax;
      if (leg.stop)
        target = Math.min(
          target,
          Math.sqrt(2 * DECEL * Math.max(0, leg.path.len - car.s - 0.05)),
        );
      if (!leg.reverse) {
        const { gap, busy } = this.leader(car);
        const room = gap - (busy ? 7 : 1.6);
        target = Math.min(target, room <= 0 ? 0 : Math.sqrt(2 * DECEL * room));
        target = Math.min(target, this.signal(car, now, gap));
      }
      const dv = Math.max(-DECEL * dt, Math.min(ACCEL * dt, target - car.v));
      car.v = Math.max(0, car.v + dv);
      car.accel = dv / dt;
      car.s += car.v * dt;
      if (
        car.mode === "drive" &&
        car.target !== null &&
        car.legs.length === 2 &&
        leg.path.len - car.s < 14
      )
        car.blinker = car.dir === 1 ? -1 : 1; // signal towards the kerb before stopping
      if (car.s >= leg.path.len - 0.02 && (!leg.stop || car.v < 0.05)) {
        car.s = 0;
        car.legs.shift();
        if (leg.reverse) car.v = 0;
        if (!car.legs.length) {
          this.arrive(car, now);
          continue;
        }
        if (car.legs[0].reverse) car.v = 0;
      }
      const cur = car.legs[0] ?? leg;
      const pose = at(cur.path, car.legs.length ? car.s : cur.path.len);
      car.x = pose.x;
      car.z = pose.z;
      if (pose.hx || pose.hz) {
        const h = Math.atan2(pose.hz, pose.hx) + (cur.reverse ? Math.PI : 0);
        // Turn smoothly; cars don't snap to a new heading.
        let d = h - car.heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        car.heading += d * Math.min(1, dt * 9);
      }
      if (car.mode === "pullout" && car.legs.length === 1) {
        car.mode = "drive";
        car.blinker = 0;
        car.target = null;
      }
      if (
        car.legs.length === 1 &&
        car.legs[0].reverse &&
        car.mode === "drive"
      ) {
        car.mode = "reverse";
        car.blinker = 0;
      }
    }
    this.cars = this.cars.filter(
      (c) => !(c.mode === "drive" && c.target === null && c.legs.length === 0),
    );
  }

  // End of the last leg: either the car is now in its bay, or it reached the
  // end of the street (left the area, or goes round to try another street).
  private arrive(car: Car, now: number) {
    if (car.mode === "reverse" && car.target !== null) {
      car.mode = "parked";
      car.v = 0;
      car.blinker = 0;
      car.parkedAt = now;
      car.dwellUntil = now + this.dwell(car.target);
      this.occupied[car.target] = true;
      this.parkedCount++;
      this.parkedTrips++;
      this.searchSeconds += now - car.spawnedAt;
      this.onChange(car.target, true, now);
      return;
    }
    car.legs = [];
    if (car.searches > 0 && car.searches < MAX_TRIES && car.parkedAt === null) {
      car.mode = "loop";
      car.loopUntil = now + LOOP_TIME;
      car.x = car.px = car.dir * EDGE;
      return;
    }
    if (car.searches >= MAX_TRIES && car.parkedAt === null) {
      this.gaveUp++;
      this.searchSeconds += now - car.spawnedAt;
    }
    car.target = null; // marks the car for removal
  }

  dwell: (bay: number) => number = () => 120;
}
