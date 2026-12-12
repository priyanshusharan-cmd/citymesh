// StreetMesh world: cars (traffic.ts), bay sensors, the radio mesh and the signs.
// One fixed step drives everything, so the live view, the recordings and the
// sweep all come from the same code and repeat exactly for a seed.
import { advertise, noise, send, spare } from "../core";
import { Belief, type Report } from "./estimate";
import {
  GATEWAYS,
  SENSORS,
  STREETS,
  bays,
  label,
  streetMesh,
  zoneOf,
} from "./mesh";
import { Traffic, type Car } from "./traffic";
import type { Action, BayView, EventRow, Mesh, Strategy, Trial } from "../core";

export const STEP = 0.1; // seconds per simulation step
export const DEADLINE = 30; // a bay change must reach the sign within 30 s
const BEACON = 2; // route beacons; 3 missed beacons = neighbour declared dead
const AGE_OUT = 6;
const LEARN = 0.35; // weight of the newest beacon in a link estimate
const HOP_COST = 0.05;
const BEAT = 60; // routine report from every bay
const CHIRP = 20; // StreetMesh: free bays (clear radio) report this often
const RETRY = 5; // StreetMesh: queued report retry interval
const SWITCH = 0.58; // ACK timeout + switch to a stored spare
const MAX_MOVING = 34;
const DWELL_DAY = 290; // mean seconds parked by day (compressed for the demo; model assumption)

// Share of bays taken by hour of day, Commercial Street area (model assumption).
const DEMAND: [number, number][] = [
  [0, 0.3],
  [6, 0.32],
  [9, 0.6],
  [12, 0.78],
  [14, 0.72],
  [17, 0.8],
  [19, 0.93],
  [21, 0.9],
  [23, 0.45],
  [24, 0.3],
];
export function demand(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < DEMAND.length; i++) {
    const [h1, v1] = DEMAND[i];
    const [h0, v0] = DEMAND[i - 1];
    if (h <= h1) {
      const f = (h - h0) / (h1 - h0);
      return v0 + (v1 - v0) * (f * f * (3 - 2 * f));
    }
  }
  return DEMAND[0][1];
}

export type Hop = {
  from: number;
  to: number;
  t0: number;
  t1: number;
  ok: boolean;
};
export type Packet = {
  id: number;
  bay: number;
  kind: "change" | "beat";
  taken: boolean;
  stamp: number; // when the sensor measured
  hops: Hop[];
  via: "primary" | "spare" | "rediscovered" | "queued";
  deliveredAt: number | null; // null = lost or still queued
  gateway: number | null;
};

type Open = { t: number; taken: boolean; index: number };

export class StreetWorld {
  readonly mesh: Mesh = streetMesh();
  full: boolean;
  t = 0;
  hour: number;
  clockRate = 0; // hours of clock per simulated second (0 = clock held)
  steps = 0;
  traffic: Traffic;
  belief: Belief;
  dead = new Map<number, number>(); // site -> time it failed
  permits = new Set<number>();
  fading = new Set<number>();
  learned: number[][] = [];
  routes: number[][] = [];
  private knownDown = new Set<number>();
  private spareCache = new Map<number, number[]>();
  private estimate = new Map<number, number>(); // StreetMesh link-loss estimates
  private onAir = new Map<number, number>();
  private epoch = 0;
  private nextBeat: number[];
  private inflight: Packet[] = [];
  private queue: { report: Report; next: number }[] = [];
  private open = new Map<number, Open>();
  private truthSince: number[] = bays.map(() => 0);
  packets: Packet[] = []; // recent, for drawing
  onPacket?: (p: Packet) => void; // observers (tests, the live view)
  events: EventRow[] = [];
  trials: Trial[] = [];
  bytes = 0;
  tx = 0;
  delivered = 0;
  lost = 0;
  falseSafe = 0;
  falseSafePeak = 0;
  recovery: number | null = null;
  gatewayHits: number[] = GATEWAYS.map(() => -1e9); // last delivery time per gateway, for the pulse

  constructor(
    readonly seed: number,
    public mode: Strategy,
    hour = 19,
  ) {
    this.full = mode === "Full";
    this.hour = hour;
    this.belief = new Belief(SENSORS, this.full);
    this.traffic = new Traffic(
      seed,
      (car) => this.choose(car),
      (bay, taken, t) => this.change(bay, taken, t),
    );
    this.traffic.dwell = (bay) => this.dwellFor(bay);
    this.traffic.prefill(demand(hour), 0, (bay) => this.dwellFor(bay));
    // Commissioning: the network starts from a survey that matches the street.
    for (const b of bays)
      this.belief.receive({
        bay: b.id,
        taken: this.traffic.occupied[b.id],
        stamp: 0,
      });
    this.nextBeat = bays.map(
      (b) => noise(seed, 31, b.id) * (this.full ? CHIRP : BEAT),
    );
    this.refresh();
  }

  // ---------- model assumptions ----------
  private dwellFor(bay: number) {
    const night = this.hour < 7 || this.hour > 22;
    const mean = night ? 2 * DWELL_DAY : DWELL_DAY;
    return mean * (0.45 + 1.1 * noise(this.seed, 3, bay, this.steps));
  }
  private alive(i: number) {
    return !this.dead.has(i);
  }
  // A parked car sits right over the in-ground sensor and shadows its radio.
  // This is the scenario's central fact: the street is fullest exactly when the
  // mesh is weakest.
  loss(u: number, v: number) {
    if (this.dead.has(u) || this.dead.has(v)) return 1;
    const a = Math.min(u, v),
      b = Math.max(u, v);
    let p = 0.03 + 0.06 * noise(this.seed, 13, a, b);
    if (u < SENSORS && this.traffic.occupied[u]) p += 0.5;
    if (v < SENSORS && this.traffic.occupied[v]) p += 0.5;
    if (this.fading.has(u) || this.fading.has(v)) p += 0.5;
    return Math.min(0.92, p);
  }

  // ---------- routing ----------
  // Every strategy refreshes routes from beacons, ignoring neighbours that have
  // missed three. StreetMesh weights each link by its expected transmissions
  // (1 / delivery rate, from its last probe) so routes run through empty bays
  // and across the road instead of under parked cars, and avoids relays inside
  // a posted roadwork permit before the digging starts.
  private refresh() {
    this.knownDown = new Set(
      [...this.dead]
        .filter(([, at]) => this.t - at >= AGE_OUT - 1e-9)
        .map(([i]) => i),
    );
    if (!this.full) {
      this.routes = advertise(this.mesh, this.knownDown);
    } else {
      const blocked = new Set([...this.knownDown, ...this.permits]);
      this.routes = this.weighted(blocked);
      // A permit must not cut off a bay that has no other way out.
      const fallback = advertise(this.mesh, this.knownDown);
      for (const i of this.mesh.sensors)
        if (!this.routes[i].length) this.routes[i] = fallback[i];
    }
    this.spareCache.clear();
  }

  // Link quality is learned from the beacons every node already sends: each
  // beacon a neighbour hears (or misses) nudges its estimate of that link.
  // A car parking over a relay shows up within a few beacons.
  private listen() {
    for (const u of this.mesh.sites.map((s) => s.id))
      for (const v of this.mesh.radio[u]) {
        if (u > v) continue;
        const key = u * 1000 + v;
        const heard =
          noise(this.seed, 17, key, this.steps) >= this.loss(u, v) ? 0 : 1;
        this.estimate.set(
          key,
          (this.estimate.get(key) ?? 0.05) * (1 - LEARN) + heard * LEARN,
        );
      }
  }

  private weighted(blocked: Set<number>, extra?: Set<number>) {
    const n = this.mesh.sites.length;
    const cost = new Float64Array(n).fill(Infinity);
    const next = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n);
    for (const g of this.mesh.gateways) if (!blocked.has(g)) cost[g] = 0;
    for (;;) {
      let j = -1;
      for (let i = 0; i < n; i++)
        if (!done[i] && cost[i] < Infinity && (j < 0 || cost[i] < cost[j]))
          j = i;
      if (j < 0) break;
      done[j] = 1;
      for (const i of this.mesh.radio[j]) {
        if (blocked.has(i) || extra?.has(i) || done[i]) continue;
        const est =
          this.estimate.get(Math.min(i, j) * 1000 + Math.max(i, j)) ?? 0.05;
        // Cost = chance the hop still fails after its 3 tries, plus a small
        // per-hop charge so equal-quality routes stay short.
        const w = cost[j] - Math.log(Math.max(1e-6, 1 - est ** 3)) + HOP_COST;
        if (w < cost[i]) {
          cost[i] = w;
          next[i] = j;
        }
      }
    }
    return this.mesh.sites.map((_, i) => {
      if (cost[i] === Infinity) return [];
      const p = [i];
      while (next[p[p.length - 1]] >= 0) p.push(next[p[p.length - 1]]);
      return p;
    });
  }

  // Stored spare, as computed from what the bay knew at the last refresh.
  backup(i: number) {
    if (this.mode === "Reactive") return [];
    let s = this.spareCache.get(i);
    if (!s) {
      s = spare(this.mesh, this.routes[i] ?? [], this.knownDown, {
        diverse: this.mode !== "Disjoint",
        groups: this.full ? this.learned : [],
      });
      this.spareCache.set(i, s);
    }
    return s;
  }

  private rediscover(bay: number, avoid: Set<number>) {
    const blocked = new Set([...this.knownDown, ...avoid]);
    blocked.delete(bay);
    return (this.full ? this.weighted(blocked) : advertise(this.mesh, blocked))[
      bay
    ];
  }

  // ---------- reports ----------
  private log(dt: number, kind: string, text: string, path?: number[]) {
    this.events.push({
      t: +(this.t + dt).toFixed(2),
      kind,
      text,
      ...(path ? { path } : {}),
    });
    if (this.events.length > 4000) this.events.splice(0, 1000);
  }

  private transmit(p: Packet, path: number[], start: number) {
    let time = start;
    for (let h = 0; h < path.length - 1; h++) {
      const u = path[h],
        v = path[h + 1];
      const r = send(
        [u, v],
        this.seed,
        ++this.epoch,
        (a, b) => this.loss(a, b),
        this.onAir,
        time,
      );
      this.tx += r.tx;
      this.bytes += r.tx * 24;
      p.hops.push({ from: u, to: v, t0: time, t1: r.time, ok: r.ok });
      time = r.time;
      if (!r.ok) return { ok: false, time, failed: v };
    }
    return { ok: path.length > 1, time, failed: -1 };
  }

  private report(r: Report, kind: Packet["kind"], retry = false) {
    const p: Packet = {
      id: this.epoch + 1,
      bay: r.bay,
      kind,
      taken: r.taken,
      stamp: r.stamp,
      hops: [],
      via: retry ? "queued" : "primary",
      deliveredAt: null,
      gateway: null,
    };
    const name = label(r.bay);
    const loud = kind === "change";
    let path = this.routes[r.bay] ?? [];
    let res = { ok: false, time: this.t, failed: -1 };
    if (path.length) res = this.transmit(p, path, this.t);
    // A queued retry takes the current best route once and goes back in the
    // queue if that fails: a stuck sensor must not flood the street every 5 s.
    if (!res.ok && path.length && !retry) {
      const failed = new Set<number>([res.failed]);
      const alt = this.backup(r.bay);
      if (alt.length && alt.join() !== path.join()) {
        p.via = "spare";
        path = alt;
        res = this.transmit(p, alt, res.time + SWITCH);
        if (!res.ok) failed.add(res.failed);
        else if (loud)
          this.log(
            res.time - this.t,
            "Spare",
            `${name} switched to its stored spare`,
            alt,
          );
      }
      // Only a state change is worth a route flood; a routine report waits for
      // the next beacon refresh.
      if (!res.ok && kind === "change") {
        const fresh = this.rediscover(r.bay, failed);
        this.bytes += (this.mesh.sites.length - this.dead.size) * 16;
        if (fresh.length) {
          p.via = "rediscovered";
          path = fresh;
          res = this.transmit(p, fresh, res.time + 3.4 + 0.31 * fresh.length);
          if (res.ok && loud)
            this.log(
              res.time - this.t,
              "Discovery",
              `${name} found a new route by flooding`,
              fresh,
            );
        }
      }
    }
    if (res.ok) {
      p.deliveredAt = res.time;
      p.gateway = path[path.length - 1];
      this.inflight.push(p);
    } else if (this.full) {
      // Store and forward: the sensor keeps the reading and tries again. A car
      // leaving, or a neighbour's radio clearing, often opens a path.
      if (
        !this.queue.some(
          (q) => q.report.bay === r.bay && q.report.stamp >= r.stamp,
        )
      ) {
        this.queue = this.queue.filter((q) => q.report.bay !== r.bay);
        this.queue.push({ report: r, next: this.t + RETRY });
        if (loud && !retry)
          this.log(
            0.7,
            "Buffered",
            `${name} queued its report; retrying every ${RETRY} s`,
          );
      }
    } else {
      this.lost++;
      if (loud)
        this.log(
          0.7,
          "Lost",
          `${name} report lost; next routine report in up to ${BEAT} s`,
        );
    }
    this.packets.push(p);
    this.onPacket?.(p);
  }

  // Ground truth changed: a car finished parking, or started to pull out.
  private change(bay: number, taken: boolean, t: number) {
    this.truthSince[bay] = t;
    const prev = this.open.get(bay);
    if (prev) this.trials[prev.index].ok = false; // superseded before it was known
    const index =
      this.trials.push({
        source: bay,
        t,
        real: true,
        ok: false,
        verdict: { type: "Unknown", location: null, delay: null, evidence: [] },
      }) - 1;
    this.open.set(bay, { t, taken, index });
    if (!this.alive(bay)) return; // a dead sensor sees nothing: this one will be missed
    this.log(
      0,
      taken ? "Parked" : "Left",
      `${label(bay)} ${taken ? "car parked" : "car left"}`,
    );
    this.report({ bay, taken, stamp: t }, "change");
    // Its routine timer restarts: the change report counts as this cycle's report.
    this.nextBeat[bay] = t + this.interval(bay);
  }

  private interval(bay: number) {
    return this.full && !this.traffic.occupied[bay] ? CHIRP : BEAT;
  }

  private deliver(p: Packet) {
    this.delivered++;
    this.belief.receive({ bay: p.bay, taken: p.taken, stamp: p.stamp });
    this.gatewayHits[GATEWAYS.indexOf(p.gateway!)] = p.deliveredAt!;
    const o = this.open.get(p.bay);
    if (o && p.stamp >= o.t && p.taken === o.taken) {
      const delay = p.deliveredAt! - o.t;
      const trial = this.trials[o.index];
      trial.ok = delay <= DEADLINE;
      trial.verdict = {
        type: trial.ok ? "Direct" : "Unknown",
        location: p.bay,
        delay: +delay.toFixed(3),
        evidence: [
          { id: p.bay, value: p.taken ? 1 : 0, arrival: +delay.toFixed(3) },
        ],
      };
      this.open.delete(p.bay);
      if (p.kind === "change" || p.via === "queued")
        this.log(
          p.deliveredAt! - this.t,
          "Sign",
          `${label(p.bay)} on the sign after ${delay.toFixed(1)} s`,
          p.hops.length
            ? [p.bay, ...p.hops.filter((h) => h.ok).map((h) => h.to)]
            : undefined,
        );
    }
  }

  // ---------- drivers ----------
  // Drivers read the kerb signs, not the street: a sign that shows a stale
  // "free" sends them to a full kerb, and they lose time circling.
  private choose(car: Car) {
    let best = 0,
      score = -Infinity;
    for (let z = 0; z < STREETS.length * 2; z++) {
      if (car.searches > 0 && z === car.street * 2 + car.side) continue;
      const k = this.belief.kerb(z, this.t);
      const s =
        k.free +
        0.25 * k.unknown +
        1.5 * noise(this.seed, 9, car.id, car.searches, z);
      if (s > score) {
        score = s;
        best = z;
      }
    }
    return { street: Math.floor(best / 2), side: (best % 2) as 0 | 1 };
  }

  // ---------- actions ----------
  apply(a: Action) {
    const names = (ids: number[]) =>
      ids.length > 3
        ? `${label(ids[0])}…${label(ids[ids.length - 1])} (${ids.length})`
        : ids.map(label).join(", ");
    switch (a.kind) {
      case "cut":
      case "trench": {
        const before = this.routes.map((r) => r.slice());
        const stored = new Map<number, number[]>();
        for (const i of this.mesh.sensors) stored.set(i, this.backup(i));
        for (const i of a.ids) if (!this.dead.has(i)) this.dead.set(i, this.t);
        if (a.kind === "trench")
          for (const i of a.ids) if (i < SENSORS) this.traffic.closed.add(i);
        if (a.ids.length >= 3) this.learned.push([...a.ids]);
        const cut = new Set(a.ids);
        let worst: number | null = null;
        for (const i of this.mesh.sensors) {
          if (cut.has(i) || !before[i].some((n) => cut.has(n))) continue;
          const sp = stored.get(i)!;
          const saved = sp.length > 0 && !sp.some((n) => cut.has(n));
          const r = saved
            ? SWITCH
            : this.mode === "Reactive"
              ? AGE_OUT + BEACON + 3.4
              : AGE_OUT + BEACON;
          worst = Math.max(worst ?? 0, r);
        }
        this.recovery = worst;
        this.log(
          0,
          a.kind === "trench" ? "Roadwork" : "Outage",
          `${names(a.ids)} offline`,
        );
        break;
      }
      case "restore": {
        const ids = a.ids.length ? a.ids : [...this.dead.keys()];
        for (const i of ids) {
          this.dead.delete(i);
          this.fading.delete(i);
          this.permits.delete(i);
          this.traffic.closed.delete(i);
          if (i < SENSORS) this.nextBeat[i] = this.t + 0.2 + 0.01 * i;
        }
        if (!a.ids.length) {
          this.permits.clear();
          this.fading.clear();
          this.traffic.closed.clear();
        }
        this.log(
          0,
          "Restore",
          `${ids.length ? names(ids) : "all sites"} back online`,
        );
        this.refresh();
        break;
      }
      case "permit":
        for (const i of a.ids) this.permits.add(i);
        this.log(0, "Permit", `Roadwork permit posted for ${names(a.ids)}`);
        if (this.full) {
          const old = this.routes.map((r) => r.join());
          this.refresh();
          const moved = this.routes.filter(
            (r, i) => r.join() !== old[i],
          ).length;
          this.log(
            0.1,
            "Pre-heal",
            `${moved} routes moved off the permit area before digging`,
          );
        }
        break;
      case "fade":
        for (const i of a.ids) this.fading.add(i);
        this.log(0, "Fade", `High radio loss at ${names(a.ids)}`);
        break;
      case "rush":
        this.hour = 19.5;
        this.log(0, "Clock", "Evening peak, 19:30");
        break;
      case "night":
        this.hour = 3;
        this.log(0, "Clock", "Night, 03:00");
        break;
      case "arrive":
        for (const i of a.ids)
          if (this.traffic.free(i)) this.traffic.spawn(this.t, i);
        break;
      case "leave":
        for (const i of a.ids) this.traffic.leave(i, this.t);
        break;
      default:
        break;
    }
  }

  // ---------- the clock ----------
  step() {
    this.t = +(this.t + STEP).toFixed(4);
    this.steps++;
    if (this.clockRate) this.hour = (this.hour + this.clockRate * STEP) % 24;
    // Arrivals keep the kerbs near the demand curve (Poisson, seeded).
    const want = (1.15 * demand(this.hour) * SENSORS) / DWELL_DAY;
    if (
      this.traffic.moving() < MAX_MOVING &&
      noise(this.seed, 1, this.steps) < want * STEP
    )
      this.traffic.spawn(this.t);
    this.traffic.step(this.t, STEP);
    const tick = (period: number) =>
      Math.floor(this.t / period) !== Math.floor((this.t - STEP) / period);
    if (tick(BEACON)) {
      if (this.full) this.listen();
      this.refresh();
      this.bytes += (this.mesh.sites.length - this.dead.size) * 12;
    }
    for (const b of bays) {
      if (this.t < this.nextBeat[b.id] || !this.alive(b.id)) continue;
      this.nextBeat[b.id] = this.t + this.interval(b.id);
      const waiting = this.queue.find((q) => q.report.bay === b.id);
      if (waiting) {
        // Already waiting to send: refresh the held reading instead of adding traffic.
        waiting.report = {
          bay: b.id,
          taken: this.traffic.occupied[b.id],
          stamp: this.t,
        };
        continue;
      }
      this.report(
        { bay: b.id, taken: this.traffic.occupied[b.id], stamp: this.t },
        "beat",
      );
    }
    for (const q of this.queue.slice()) {
      if (this.t < q.next) continue;
      this.queue = this.queue.filter((x) => x !== q);
      if (!this.alive(q.report.bay)) continue;
      this.report(q.report, "beat", true);
    }
    for (const p of this.inflight.slice()) {
      if (p.deliveredAt! > this.t) continue;
      this.inflight = this.inflight.filter((x) => x !== p);
      this.deliver(p);
    }
    for (const [bay, o] of this.open)
      if (this.t - o.t > DEADLINE) this.open.delete(bay);
    let wrong = 0;
    for (const b of bays)
      if (
        this.traffic.occupied[b.id] &&
        this.t - this.truthSince[b.id] > DEADLINE &&
        this.belief.shown(b.id, this.t) === "free"
      )
        wrong++;
    this.falseSafe = wrong;
    this.falseSafePeak = Math.max(this.falseSafePeak, wrong);
    if (this.steps % 20 === 0)
      this.packets = this.packets.filter(
        (p) => (p.deliveredAt ?? p.hops.at(-1)?.t1 ?? this.t) > this.t - 6,
      );
  }

  run(seconds: number) {
    const n = Math.round(seconds / STEP);
    for (let i = 0; i < n; i++) this.step();
  }

  // Live view only: swap the network's strategy on the same street, so the
  // cars carry on and only the radio behaviour changes. Reports already
  // received stay; how old ones are trusted follows the new strategy.
  switchTo(mode: Strategy) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.full = mode === "Full";
    const old = this.belief;
    this.belief = new Belief(SENSORS, this.full);
    for (const r of old.last) if (r) this.belief.receive(r);
    this.queue = [];
    for (const b of bays)
      this.nextBeat[b.id] = Math.min(
        this.nextBeat[b.id],
        this.t + this.interval(b.id),
      );
    this.refresh();
    this.log(
      0,
      "Strategy",
      `Network switched to ${mode === "Full" ? "StreetMesh" : mode}`,
    );
  }

  // ---------- read-outs ----------
  bayViews(): BayView[] {
    return this.belief.view(this.t);
  }
  watched() {
    return this.mesh.sensors.filter(
      (i) => this.alive(i) && (this.routes[i]?.length ?? 0) > 0,
    );
  }
  queued() {
    return this.queue.map((q) => q.report.bay);
  }
  zoneOf = zoneOf;
}
