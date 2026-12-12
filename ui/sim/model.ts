export const modes = ["Reactive", "Disjoint", "Diverse", "HydraMesh"] as const;
export type Strategy = (typeof modes)[number];
export const patterns = ["Scattered", "Corridor", "Targeted"] as const;
export type Pattern = (typeof patterns)[number];
export const corridors = ["North", "Garden", "Central", "Market", "South"];
export const nameOf = (id: number) =>
  id >= 120
    ? "GW " + (id === 120 ? "West" : "East")
    : "S" + String(id + 1).padStart(3, "0");
export type Site = { id: number; x: number; z: number; zone: number };
export type City = {
  sites: Site[];
  radio: number[][];
  pipes: number[][];
  dist: number[][];
};
export type Action = {
  kind:
    | "cut"
    | "restore"
    | "permit"
    | "leak"
    | "trench"
    | "dip"
    | "fade"
    | "wait"
    | "reset";
  ids: number[];
  source: number;
  seconds?: number;
};
export type EventRow = {
  t: number;
  kind: string;
  text: string;
  path?: number[];
};
export type Observation = { id: number; bar: number; arrival: number };
export type Alarm = {
  type: "Direct" | "Inferred" | "Unknown" | "Clear";
  location: number | null;
  delay: number | null;
  evidence: Observation[];
  fit?: number;
};
export type Trial = {
  source: number;
  alarm: Alarm;
  ok: boolean;
  leak: boolean;
  t: number;
};
export type Frame = {
  t: number;
  action: Action;
  down: number[];
  permits: number[];
  fading: number[];
  learned: number[][];
  routes: number[][];
  backup: number[][];
  active: number[];
  events: EventRow[];
  pressure: number[];
  watched: number[];
  bytes: number;
  tx: number;
  buffer: number[];
  recovery: number | null;
  trials: Trial[];
  alarm: Alarm | null;
};
export type Run = { seed: number; mode: Strategy; frames: Frame[] };
export type Stats = {
  awareness: number | null;
  direct: number | null;
  inferred: number | null;
  coverage: number;
  precision: number | null;
  recall: number | null;
  recovery: number | null;
  bytes: number;
  tx: number;
  missed: number;
  falseAlarms: number;
};
export type Sample = Stats & {
  seed: number;
  pattern: Pattern;
  loss: number;
  mode: Strategy;
};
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
export const sensors = range(120);
export function city(seed: number): City {
  const sites: Site[] = sensors.map((id) => ({
    id,
    x: ((id % 24) - 11.5) * 2 + (noise(seed, id) - 0.5) * 0.45,
    z: (Math.floor(id / 24) - 2) * 5 + (noise(id, seed) - 0.5) * 0.35,
    zone: Math.floor(id / 24),
  }));
  sites.push(
    { id: 120, x: -25, z: 0, zone: -1 },
    { id: 121, x: 25, z: 0, zone: -1 },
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
  return { sites, radio, pipes, dist };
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
