// What the street signs show. This file sees only reports that reached a
// gateway: bay id, the state the sensor measured, and when it measured it.
// It must never import traffic.ts or world.ts (ground truth). A test checks.
import { PER_SIDE } from "./mesh";
import type { BayView } from "./types";

export type Report = { bay: number; taken: boolean; stamp: number };
export type Shown = BayView["shown"];

// Full (StreetMesh) trusts a "free" only while it is fresher than the alert
// deadline. A bay that was taken longer ago than that can therefore never still
// be shown free: unknown is never shown as free. Free bays have clear radio, so
// they can afford to report every 20 s to keep their "free" fresh.
export const FREE_FRESH = 30;
export const TAKEN_FRESH = 180;

export class Belief {
  last: (Report | null)[];
  constructor(
    count: number,
    private honest: boolean,
  ) {
    this.last = Array.from({ length: count }, () => null);
  }

  // Reports can arrive out of order; only a newer measurement replaces an older one.
  receive(r: Report) {
    const prev = this.last[r.bay];
    if (!prev || r.stamp >= prev.stamp) this.last[r.bay] = r;
  }

  shown(bay: number, now: number): Shown {
    const r = this.last[bay];
    if (!r) return "unknown";
    if (!this.honest) return r.taken ? "taken" : "free"; // last word, however old
    const age = now - r.stamp;
    if (!r.taken && age > FREE_FRESH) return "unknown";
    if (r.taken && age > TAKEN_FRESH) return "unknown";
    return r.taken ? "taken" : "free";
  }

  view(now: number): BayView[] {
    return this.last.map((r, id) => ({
      id,
      shown: this.shown(id, now),
      age: r ? +(now - r.stamp).toFixed(1) : Infinity,
    }));
  }

  // One sign per kerb: what a driver at the street entrance reads.
  kerb(zone: number, now: number) {
    let free = 0,
      unknown = 0,
      taken = 0;
    for (let k = 0; k < PER_SIDE; k++) {
      const s = this.shown(zone * PER_SIDE + k, now);
      if (s === "free") free++;
      else if (s === "unknown") unknown++;
      else taken++;
    }
    return { free, unknown, taken };
  }
}
