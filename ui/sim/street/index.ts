// StreetMesh as a contract v2 Scenario: what the shell, the Lab and the sweep call.
import { noise, range } from "../core";
import { bayId, label, streetMesh, SENSORS, PER_SIDE } from "./mesh";
import { DEADLINE, StreetWorld } from "./world";
import type {
  Action,
  BaseFrame,
  BayView,
  Mesh,
  Pattern,
  Run,
  Sample,
  Scenario,
  Stats,
  Strategy,
} from "../core";
import { lossLevels, patterns, strategies } from "../core";

// StreetFrame from the contract, plus read-outs the street view uses.
export type StreetFrame = BaseFrame & {
  clock: number;
  bays: BayView[];
  falseSafe: number; // now
  falseSafePeak: number; // worst moment so far
  signs: { free: number; unknown: number; taken: number }[]; // per kerb
  parked: number;
  searching: number; // cars driving round looking for a bay
  gaveUp: number;
};

export function frameOf(
  w: StreetWorld,
  action: Action,
  events = w.events.slice(),
): StreetFrame {
  const src = action.source;
  return {
    t: w.t,
    action,
    down: [...w.dead.keys()],
    permits: [...w.permits],
    fading: [...w.fading],
    learned: w.learned.map((g) => g.slice()),
    routes: w.routes.map((r) => r.slice()),
    backup: w.mesh.sites.map((s) =>
      s.kind === "sensor" ? w.backup(s.id) : [],
    ),
    active: w.routes[src]?.slice() ?? [],
    events,
    watched: w.watched(),
    bytes: w.bytes,
    tx: w.tx,
    buffer: w.queued(),
    recovery: w.recovery,
    trials: w.trials.map((t) => ({ ...t, verdict: { ...t.verdict } })),
    clock: +w.hour.toFixed(3),
    bays: w.bayViews(),
    falseSafe: w.falseSafe,
    falseSafePeak: w.falseSafePeak,
    signs: range(6).map((z) => w.belief.kerb(z, w.t)),
    parked: w.traffic.parkedCount,
    searching: w.traffic.cars.filter(
      (c) => c.searches > 0 && c.parkedAt === null,
    ).length,
    gaveUp: w.traffic.gaveUp,
  };
}

export function simulate(
  seed: number,
  mode: Strategy,
  actions: Action[],
): Run<StreetFrame> {
  const w = new StreetWorld(seed, mode);
  const frames: StreetFrame[] = [
    frameOf(w, { kind: "wait", ids: [], source: signatureSource }, []),
  ];
  for (const a of actions) {
    const from = w.events.length;
    w.recovery = null;
    w.apply(a);
    w.run(a.seconds ?? 10);
    frames.push(frameOf(w, a, w.events.slice(from)));
  }
  return { seed, mode, frames };
}

export function stats(f: StreetFrame): Stats {
  const real = f.trials.filter((t) => t.real);
  const hits = real.filter((t) => t.ok);
  const ratio = (n: number, d: number) => (d ? (100 * n) / d : null);
  return {
    awareness: ratio(hits.length, real.length),
    direct: ratio(hits.length, real.length), // every street hit is a delivered report
    inferred: null, // StreetMesh does not infer bay states; it declares them unknown
    coverage: (100 * f.watched.length) / SENSORS,
    falseSafe: f.falseSafePeak,
    falseAlarms: 0, // there are no alarms in the parking scenario
    precision: null,
    recall: null,
    recovery: f.recovery,
    bytes: f.bytes,
    tx: f.tx,
    missed: real.length - hits.length,
  };
}

// Judge incident: Commercial St at the evening peak. A resurfacing crew posts a
// permit for the north kerb, digs, and later cuts the south kerb too. Cars keep
// parking inside the dead stretch, where no sensor can report them.
const north = (k: number) => bayId(0, 0, k);
const south = (k: number) => bayId(0, 1, k);
export const signatureSource = north(7);
export function signature(): Action[] {
  const permit = range(6).map((k) => north(4 + k));
  return [
    { kind: "rush", ids: [], source: signatureSource, seconds: 40 },
    { kind: "permit", ids: permit, source: signatureSource, seconds: 20 },
    { kind: "trench", ids: permit, source: signatureSource, seconds: 30 },
    {
      kind: "cut",
      ids: range(5).map((k) => south(8 + k)),
      source: south(10),
      seconds: 40,
    },
    { kind: "restore", ids: [], source: signatureSource, seconds: 30 },
  ];
}

export function losses(
  mesh: Mesh,
  seed: number,
  pattern: Pattern,
  pct: number,
) {
  const start = Math.floor(noise(seed, 901) * 6);
  const score = (i: number) =>
    pattern === "Targeted"
      ? -mesh.radio[i].length -
        5 * Number(mesh.radio[i].some((n) => n >= SENSORS)) +
        noise(seed, i, 98)
      : pattern === "Corridor"
        ? ((mesh.sites[i].zone - start + 6) % 6) * PER_SIDE + (i % PER_SIDE)
        : noise(seed, i, 91);
  return mesh.sensors
    .slice()
    .sort((a, b) => score(a) - score(b))
    .slice(0, Math.round((SENSORS * pct) / 100));
}

// One sweep run: evening peak, failures at t = 20 s, measured over the next 100 s.
export function sweep(
  first = 1,
  count = 20,
  only: readonly Pattern[] = patterns,
  progress?: (p: number) => void,
): Sample[] {
  const mesh = streetMesh();
  const out: Sample[] = [];
  for (const seed of range(count).map((n) => n + first)) {
    for (const pattern of only)
      for (const loss of lossLevels) {
        const ids = losses(mesh, seed, pattern, loss);
        for (const mode of strategies) {
          const run = simulate(seed, mode, [
            { kind: "rush", ids: [], source: 0, seconds: 20 },
            { kind: "cut", ids, source: ids[0] ?? 0, seconds: 100 },
          ]);
          const f = run.frames[2];
          // Count only changes after the failure, so every strategy is scored on the same window.
          const window = {
            ...f,
            trials: f.trials.filter((t) => t.t >= run.frames[1].t),
          };
          out.push({
            ...stats(window),
            recovery: f.recovery,
            scenario: "street",
            seed,
            pattern,
            loss,
            mode,
          });
        }
      }
    progress?.((seed - first + 1) / count);
  }
  return out;
}

export const street: Scenario<StreetFrame> = {
  id: "street",
  name: "StreetMesh",
  subject: "bay change",
  deadline: DEADLINE,
  label,
  mesh: () => streetMesh(),
  signature: () => signature(),
  simulate: (seed, mode, actions) => simulate(seed, mode, actions),
  stats,
  losses,
  sweep,
};
