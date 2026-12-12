// Contract v2 section 3 core API, written for any Mesh.
// TEMPORARY: this is a stand-in for ui/sim/core/ until Abdul's refactor (hydramesh
// block B) lands on main. The behaviour follows ui/sim/routing.ts at 8b6f61d with
// the hard-coded gateways removed. When the real core exists, street code imports
// from it and this file is deleted.
import type { LinkLoss, Mesh, Near } from "./types";

export function noise(...keys: number[]) {
  let h = 2166136261;
  for (const x of keys) {
    h = Math.imul(h ^ x, 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const range = (n: number) => Array.from({ length: n }, (_, i) => i);

// Gateway flood: every site learns its fewest-hop path to any gateway.
export function advertise(mesh: Mesh, blocked: Set<number>) {
  const paths: number[][] = mesh.sites.map(() => []);
  const q = mesh.gateways.filter((g) => !blocked.has(g));
  for (const g of q) paths[g] = [g];
  for (const j of q)
    for (const i of mesh.radio[j]) {
      if (blocked.has(i) || paths[i].length) continue;
      paths[i] = [i, ...paths[j]];
      q.push(i);
    }
  return paths;
}

// Backup path that avoids the primary's relays. With `diverse`, relays in the
// primary's zones cost +5 and relays in learned co-failure groups cost +8.
export function spare(
  mesh: Mesh,
  path: number[],
  down: Set<number>,
  opts: { diverse: boolean; groups: number[][] },
) {
  if (path.length < 3) return [];
  const avoid = new Set(path.slice(1, -1));
  const zones = new Set([...avoid].map((i) => mesh.sites[i].zone));
  const risk = new Set(
    opts.groups.filter((g) => g.some((i) => avoid.has(i))).flat(),
  );
  const gateways = new Set(mesh.gateways);
  const n = mesh.sites.length;
  const prev = new Int32Array(n).fill(-1);
  const cost = new Float64Array(n).fill(Infinity);
  const start = path[0];
  cost[start] = 0;
  const q = [start];
  while (q.length) {
    let best = 0;
    for (let k = 1; k < q.length; k++) if (cost[q[k]] < cost[q[best]]) best = k;
    const j = q.splice(best, 1)[0];
    if (gateways.has(j)) {
      const out = [j];
      while (prev[out[0]] >= 0) out.unshift(prev[out[0]]);
      return out;
    }
    for (const i of mesh.radio[j]) {
      if (down.has(i) || avoid.has(i)) continue;
      const w =
        cost[j] +
        1 +
        (opts.diverse && zones.has(mesh.sites[i].zone) ? 5 : 0) +
        (opts.diverse && risk.has(i) ? 8 : 0);
      if (w >= cost[i]) continue;
      if (cost[i] === Infinity) q.push(i);
      prev[i] = j;
      cost[i] = w;
    }
  }
  return [];
}

// Hop-by-hop delivery: 3 tries per hop, 74 ms a try, 120 ms after a missed ACK.
// `onAir` holds when each sender is next free, so packets queue behind each other.
export function send(
  path: number[],
  seed: number,
  epoch: number,
  loss: LinkLoss,
  onAir: Map<number, number>,
  start: number,
) {
  let time = start,
    tx = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const u = path[i],
      v = path[i + 1];
    time = Math.max(time, onAir.get(u) ?? 0);
    const p = loss(u, v);
    let ack = false;
    for (let retry = 0; retry < 3; retry++) {
      tx++;
      time += 0.074;
      if (noise(seed, epoch, u, v, retry, path[0]) >= p) {
        ack = true;
        break;
      }
      time += 0.12;
    }
    onAir.set(u, time);
    if (!ack) return { tx, time, ok: false };
  }
  return { tx, time, ok: path.length > 1 };
}

export function coverage(mesh: Mesh, paths: number[][], near: Near) {
  const connected = (j: number) => paths[j].length > 0;
  return mesh.sensors.filter((i) => connected(i) || near(i, connected));
}

export function recommend(mesh: Mesh, failed: number[], near: Near) {
  const down = new Set(failed);
  const base = coverage(mesh, advertise(mesh, down), near).length;
  return failed
    .map((id) => {
      down.delete(id);
      const gain = coverage(mesh, advertise(mesh, down), near).length - base;
      down.add(id);
      return { id, gain };
    })
    .sort((a, b) => b.gain - a.gain || a.id - b.id);
}
