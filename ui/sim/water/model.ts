import { noise, range } from "../core/random";
import {
  strategies as modes,
  patterns,
  type Mesh,
  type MeshSite as Site,
  type Action,
  type Pattern,
} from "../core/types";
export { noise, range, modes, patterns };
export type {
  Action,
  Pattern,
  Strategy,
  Stats,
  Sample,
  Trial,
  EventRow,
  Verdict as Alarm,
  WaterFrame as Frame,
} from "../core/types";
export type { Run } from "./types";
export type Observation = { id: number; value: number; arrival: number };
export type City = Mesh & { pipes: number[][]; dist: number[][] };
export const corridors = ["North", "Garden", "Central", "Market", "South"];
export const nameOf = (id: number) =>
  id >= 120
    ? "GW " + (id === 120 ? "West" : "East")
    : "S" + String(id + 1).padStart(3, "0");
export const sensors = range(120);
export function city(seed: number): City {
  const sites: Site[] = sensors.map((id) => ({
    id,
    kind: "sensor",
    x: ((id % 24) - 11.5) * 2 + (noise(seed, id) - 0.5) * 0.45,
    z: (Math.floor(id / 24) - 2) * 5 + (noise(id, seed) - 0.5) * 0.35,
    zone: Math.floor(id / 24),
  }));
  sites.push(
    { id: 120, x: -25, z: 0, zone: -1, kind: "gateway" },
    { id: 121, x: 25, z: 0, zone: -1, kind: "gateway" },
  );
  const radio = sites.map(() => [] as number[]),
    pipes = sensors.map(() => [] as number[]);
  function link(g: number[][], i: number, j: number) {
    g[i].push(j);
    g[j].push(i);
  }
  for (const i of sensors) {
    const col = i % 24;
    if (col < 23) {
      link(radio, i, i + 1);
      link(pipes, i, i + 1);
    }
    if (col < 22) link(radio, i, i + 2);
    if (i < 96) {
      link(radio, i, i + 24);
      if (col < 23 && noise(seed, 23, i) > 0.45) link(radio, i, i + 25);
      if ([2, 7, 11, 16, 21].includes(col)) link(pipes, i, i + 24);
    }
    if (col < 2 && i >= 24 && i < 96) link(radio, i, 120);
    if (col > 21 && i >= 24 && i < 96) link(radio, i, 121);
  }
  const dist = sensors.map((i) => {
    const d = sensors.map(() => Infinity);
    d[i] = 0;
    const q = [i];
    for (const j of q)
      for (const k of pipes[j])
        if (d[k] > d[j] + 1) {
          d[k] = d[j] + 1;
          q.push(k);
        }
    return d;
  });
  return { sites, radio, pipes, dist, sensors, gateways: [120, 121] };
}
export function losses(c: City, seed: number, pattern: Pattern, pct: number) {
  const order = sensors.slice(),
    start = Math.floor(noise(seed, 901) * 5);
  const score = (i: number) =>
    pattern === "Targeted"
      ? -c.radio[i].length -
        Number(c.radio[i].some((n) => n >= 120)) * 5 +
        noise(seed, i, 98)
      : pattern === "Corridor"
        ? ((c.sites[i].zone + 5 - start) % 5) * 24 + (i % 24)
        : noise(seed, i, 91);
  return order
    .sort((a, b) => score(a) - score(b))
    .slice(0, Math.round(1.2 * pct));
}
export const idle: Action = { kind: "wait", source: 35, ids: [] };
export function signature(c: City): Action[] {
  const cut = [27, 28, 29, 30, 31];
  return [
    { kind: "trench", ids: cut, source: 35 },
    { kind: "trench", ids: c.radio[35], source: 35 },
    {
      kind: "restore",
      ids: [...new Set([...cut, ...c.radio[35]])],
      source: 35,
    },
  ];
}
