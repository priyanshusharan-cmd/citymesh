// HydraMesh contract v1.0: TypeScript mirror of contract/CONTRACT.md.
// If this file and CONTRACT.md disagree, CONTRACT.md wins; fix this file in a contract PR.

export const CONTRACT_VERSION = "1.0";

export type NodeId = string;      // "N007"
export type GatewayId = string;   // "GW1"
export type SegmentId = string;   // "P07"
export type CorridorId = string;  // "C3"

export interface City {
  v: string;
  seed: number;
  name: string;
  bounds: { w: number; h: number };
  corridors: { id: CorridorId; name: string }[];
  nodes: {
    id: NodeId | GatewayId;
    kind: "sensor" | "gateway";
    x: number; y: number;
    corridor: CorridorId | null;
    segment: SegmentId | null;
  }[];
  radio_links: { a: string; b: string; quality: number }[];
  junctions: { id: string; x: number; y: number }[];
  segments: {
    id: SegmentId; from: string; to: string; length_m: number;
    corridor: CorridorId; sensors: NodeId[];
  }[];
}

export type Strategy = "reactive" | "disjoint" | "risk_aware" | "hydramesh";
export type FailureMode = "random" | "corridor" | "targeted";
export type Rung = 0 | 1 | 2 | 3 | 4 | 5;
export type AlertState = "direct" | "suspected" | "insufficient";
export type SegmentWatch = "watched" | "direct_leak" | "suspected_leak" | "blind";

interface Base { v: string; seq: number; t: number }

export type SimEvent = Base & (
  | { type: "sim_started"; seed: number; strategy: Strategy; scenario: string }
  | { type: "node_failed"; node: NodeId; cause: "random" | "corridor" | "targeted" | "trench" | "manual" | "battery" }
  | { type: "node_restored"; node: NodeId; cause: "manual" | "advisor" | "repair" }
  | { type: "gateway_failed" | "gateway_restored"; gateway: GatewayId }
  | { type: "link_changed"; a: string; b: string; quality: number }
  | { type: "permit"; corridor: CorridorId; start_t: number; end_t: number }
  | { type: "route_changed"; node: NodeId; next_hop: string | null; path: string[]; rung: Rung;
      reason: "startup" | "ack_timeout" | "pre_heal" | "rediscovery" | "restored" | "permit_ended" }
  | { type: "packet"; id: string; kind: "routine" | "alert" | "control"; origin: NodeId; path: string[];
      sent_t: number; outcome: "delivered" | "dropped" | "buffered";
      latency_s: number | null; dropped_at: string | null }
  | { type: "zone_isolated"; zone_id: string; nodes: NodeId[] }
  | { type: "zone_reconnected"; zone_id: string; nodes: NodeId[]; replayed: number }
  | { type: "alert"; id: string; segment: SegmentId; state: AlertState;
      evidence: { sensors: { node: NodeId; drop_bar: number }[]; strength: "low" | "medium" | "high" };
      latency_s: number | null; on_time: boolean }
  | { type: "segment_state"; segment: SegmentId; state: SegmentWatch }
  | { type: "advisor"; candidates: { node: NodeId; predicted_gain: number }[]; metric: "pipe_watched" }
  | ({ type: "metrics" } & Metrics)
  | { type: "truth_leak"; segment: SegmentId; magnitude: number; start_t: number }
  | { type: "ack"; cmd_id: string; ok: boolean; error: string | null }
  | { type: "sim_ended"; summary: ResultRow }
);

export interface Metrics {
  awareness: number; awareness_direct: number; awareness_inferred: number;
  pipe_watched: number; alive: number; reachable: number;
  control_bytes_per_min: number; false_alarms: number; recovery_s: number | null;
}

export type Command = { cmd_id: string } & (
  | { cmd: "reset"; seed: number; strategy: Strategy }
  | { cmd: "pause" | "resume" | "ask_advisor" }
  | { cmd: "speed"; x: number }
  | { cmd: "set_strategy"; strategy: Strategy }
  | { cmd: "kill_node" | "restore_node"; node: NodeId }
  | { cmd: "kill_gateway" | "restore_gateway"; gateway: GatewayId }
  | { cmd: "dig_trench"; corridor: CorridorId; segment?: SegmentId }
  | { cmd: "fail_region"; polygon: [number, number][] }
  | { cmd: "set_failure"; pct: number; mode: FailureMode }
  | { cmd: "inject_leak"; segment: SegmentId; magnitude: number }
  | { cmd: "demand_spike"; corridor: CorridorId; factor: number }
  | { cmd: "publish_permit"; corridor: CorridorId; start_t: number; end_t: number }
);

export interface ResultRow {
  strategy: Strategy; failure_mode: FailureMode; failure_pct: number; seed: number;
  awareness: number; awareness_direct: number; awareness_inferred: number; false_alarms: number;
  pipe_watched: number; recovery_s: number | null; control_bytes_per_min: number;
  precision: number; recall: number;
}
