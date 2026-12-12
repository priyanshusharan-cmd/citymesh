// Mesh contract v2.0: TypeScript mirror of CONTRACT.md. If the two disagree, CONTRACT.md wins.
// Copy these into ui/sim/core/types.ts; do not import from contract/ at runtime.

export const CONTRACT_VERSION = "2.0";

// ---- Mesh (section 2) ----
export type MeshSite = {
  id: number; // dense 0..n-1, sensors first, gateways last
  x: number; // scene units, ground plane
  z: number;
  zone: number; // shared-risk group (street / corridor)
  kind: "sensor" | "gateway";
};
export type Mesh = {
  sites: MeshSite[];
  radio: number[][]; // symmetric adjacency
  sensors: number[];
  gateways: number[];
};

// ---- Strategies, patterns (sections 3 and 4) ----
export const strategies = ["Reactive", "Disjoint", "Diverse", "Full"] as const;
export type Strategy = (typeof strategies)[number];
export const patterns = ["Scattered", "Corridor", "Targeted"] as const;
export type Pattern = (typeof patterns)[number];
export const lossLevels = [0, 10, 20, 30, 40, 50] as const;
export type Rung = 0 | 1 | 2 | 3 | 4 | 5; // normal, pre-heal, spare, rediscover, infer, blind

// ---- Core API signatures (section 3, owned by Abdul) ----
export type LinkLoss = (u: number, v: number) => number; // probability 0..1
export type Near = (site: number, connected: (j: number) => boolean) => boolean;
export interface Core {
  advertise(mesh: Mesh, blocked: Set<number>): number[][];
  spare(
    mesh: Mesh,
    path: number[],
    down: Set<number>,
    opts: { diverse: boolean; groups: number[][] },
  ): number[];
  send(
    path: number[],
    seed: number,
    epoch: number,
    loss: LinkLoss,
    onAir: Map<number, number>,
    start: number,
  ): { tx: number; time: number; ok: boolean };
  coverage(mesh: Mesh, paths: number[][], near: Near): number[];
  recommend(
    mesh: Mesh,
    failed: number[],
    near: Near,
  ): { id: number; gain: number }[];
  noise(...keys: number[]): number; // 0..1, deterministic
}

// ---- Actions (section 4) ----
export type CoreActionKind =
  "cut" | "restore" | "permit" | "fade" | "trench" | "wait" | "reset";
export type WaterActionKind = "leak" | "dip";
export type StreetActionKind = "rush" | "night" | "arrive" | "leave";
export type Action = {
  kind: CoreActionKind | WaterActionKind | StreetActionKind;
  ids: number[];
  source: number;
  seconds?: number; // time advance for this action (default 10)
};

// ---- Frames (section 4) ----
export type EventRow = {
  t: number;
  kind: string;
  text: string;
  path?: number[];
};
export type Verdict = {
  type: "Direct" | "Inferred" | "Unknown" | "Clear";
  location: number | null;
  delay: number | null; // seconds after the event
  evidence: { id: number; value: number; arrival: number }[];
  fit?: number; // residual, never a confidence %
};
export type Trial = {
  source: number;
  t: number;
  real: boolean;
  verdict: Verdict;
  ok: boolean;
};

export type BaseFrame = {
  t: number;
  action: Action;
  down: number[];
  permits: number[];
  fading: number[];
  learned: number[][];
  routes: number[][];
  backup: number[][];
  active: number[]; // route of action.source
  events: EventRow[];
  watched: number[];
  bytes: number;
  tx: number;
  buffer: number[];
  recovery: number | null;
  trials: Trial[];
};
export type WaterFrame = BaseFrame & {
  pressure: number[];
  alarm: Verdict | null;
};
export type BayView = {
  id: number;
  shown: "free" | "taken" | "unknown";
  age: number;
};
export type StreetFrame = BaseFrame & { clock: number; bays: BayView[] };

export type Run<F extends BaseFrame = BaseFrame> = {
  seed: number;
  mode: Strategy;
  frames: F[];
};

// ---- Stats and samples (section 4) ----
export type Stats = {
  awareness: number | null; // headline, %
  direct: number | null;
  inferred: number | null;
  coverage: number; // %
  falseSafe: number | null; // must be 0 for Full
  falseAlarms: number;
  precision: number | null;
  recall: number | null;
  recovery: number | null; // s
  bytes: number;
  tx: number;
  missed: number;
};
export type ScenarioId = "water" | "street";
export type Sample = Stats & {
  scenario: ScenarioId;
  seed: number;
  pattern: Pattern;
  loss: number;
  mode: Strategy;
};
export const csvHeader =
  "scenario,mode,pattern,loss,seed,awareness,direct,inferred,coverage,falseSafe,falseAlarms,precision,recall,recovery,bytes,tx,missed";

// ---- Scenario module (section 4) ----
export interface Scenario<F extends BaseFrame = BaseFrame> {
  id: ScenarioId;
  name: "HydraMesh" | "StreetMesh";
  subject: string;
  deadline: number; // s
  label(id: number): string;
  mesh(seed: number): Mesh;
  signature(mesh: Mesh): Action[];
  simulate(
    seed: number,
    mode: Strategy,
    actions: Action[],
    mesh?: Mesh,
  ): Run<F>;
  stats(frame: F): Stats;
  losses(mesh: Mesh, seed: number, pattern: Pattern, pct: number): number[];
  sweep(
    first: number,
    count: number,
    patterns?: readonly Pattern[],
    progress?: (p: number) => void,
  ): Sample[];
}
