import type { Mesh, Near, LinkLoss } from "./types";
import { noise } from "./random";
// Gateway advertisements propagate one hop at a time. A receiver accepts a
// strictly shorter simple path. The simulator owns the message schedule.
export function advertise(c: Mesh, blocked: Set<number>) {
  const paths: number[][] = c.sites.map(() => []);
  const q = c.gateways.filter((i) => !blocked.has(i));
  for (const i of q) paths[i] = [i];
  for (const j of q)
    for (const i of c.radio[j]) {
      if (blocked.has(i) || paths[i].length) continue;
      paths[i] = [i, ...paths[j]];
      q.push(i);
    }
  return paths;
}
// Search alternate advertised paths while avoiding the primary's risk groups.
// State is local to a discovery request, bounded by the number of relays.
export function spare(
  c: Mesh,
  path: number[],
  down: Set<number>,
  { diverse, groups }: { diverse: boolean; groups: number[][] },
) {
  if (path.length < 3) return [];
  const avoid = new Set(path.slice(1, -1)),
    zones = new Set([...avoid].map((i) => c.sites[i].zone));
  const risk = new Set(
    groups.filter((g) => g.some((i) => avoid.has(i))).flat(),
  );
  const start = path[0],
    prev = new Int32Array(c.sites.length).fill(-1),
    cost = new Float64Array(c.sites.length).fill(Infinity);
  cost[start] = 0;
  const q = [start];
  while (q.length) {
    let best = 0;
    for (let k = 1; k < q.length; k++) if (cost[q[k]] < cost[q[best]]) best = k;
    const j = q.splice(best, 1)[0];
    if (c.gateways.includes(j)) {
      const out = [j];
      while (prev[out[0]] >= 0) out.unshift(prev[out[0]]);
      return out;
    }
    for (const i of c.radio[j]) {
      if (down.has(i) || avoid.has(i)) continue;
      const w =
        cost[j] +
        1 +
        (diverse && zones.has(c.sites[i].zone) ? 5 : 0) +
        (diverse && risk.has(i) ? 8 : 0);
      if (w >= cost[i]) continue;
      if (cost[i] === Infinity) q.push(i);
      prev[i] = j;
      cost[i] = w;
    }
  }
  return [];
}
export function coverage(c: Mesh, paths: number[][], near: Near) {
  return c.sensors.filter(
    (i) => paths[i].length || near(i, (j) => !!paths[j].length),
  );
}
export function recommend(c: Mesh, failed: number[], near: Near) {
  const down = new Set(failed),
    base = coverage(c, advertise(c, down), near).length;
  return failed
    .map((id) => {
      down.delete(id);
      const gain = coverage(c, advertise(c, down), near).length - base;
      down.add(id);
      return { id, gain };
    })
    .sort((a, b) => b.gain - a.gain || a.id - b.id);
}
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
    const probability = loss(u, v);
    let ack = false;
    for (let retry = 0; retry < 3; retry++) {
      tx++;
      time += 0.074;
      if (noise(seed, epoch, u, v, retry, path[0]) >= probability) {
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
