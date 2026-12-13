// The live street: two copies of the same street (same seed, same events), one
// run by the strategy on screen and one by its rival, stepped together so the
// metric strip can compare them second by second.
import { StreetWorld, STEP, DEADLINE, demand } from "../../sim/street/world";
import { bays, label, PER_SIDE, SENSORS } from "../../sim/street/mesh";
import type { Action, Strategy } from "../../sim/core";
import type { Lens } from "./view";

export const NAMES: Record<Strategy, string> = {
  Reactive: "Basic reroute",
  Disjoint: "One spare route",
  Diverse: "Spare on another street",
  Full: "StreetMesh",
};
const rival = (m: Strategy): Strategy => (m === "Full" ? "Reactive" : "Full");

const hhmm = (h: number) =>
  `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;

export type Metrics = {
  right: number; // % of bays whose sign state equals the street
  unknown: number; // bays shown as unknown
  falseFree: number; // bays taken > 30 s that the sign still calls free
  onTime: number | null; // % of recent bay changes on the sign within 30 s
  circling: number; // drivers driving round looking for a bay
  load: number; // radio bytes per minute
};

export type FeedRow = {
  id: number;
  t: number;
  kind: string;
  text: string;
  tone: Tone;
};
export type Tone = "info" | "good" | "warn" | "bad" | "you";

type Step = {
  at: number;
  caption: string;
  run: () => void;
  lens?: Lens;
};

// World events worth a row in the feed. Bay-by-bay parking is shown on the
// street itself and would flood the list at rush hour.
const FEED: Record<string, Tone> = {
  Spare: "good",
  Discovery: "warn",
  Buffered: "warn",
  Lost: "bad",
  Outage: "bad",
  Roadwork: "bad",
  Permit: "warn",
  "Pre-heal": "good",
  Restore: "good",
  Fade: "warn",
  Strategy: "info",
};

export class Live {
  main: StreetWorld;
  other: StreetWorld;
  speed = 1;
  playing = true;
  dayRun = true; // the clock runs from the start, so the day-night cycle shows
  private acc = 0;
  private feedFrom = 0;
  private rowId = 0;
  feed: FeedRow[] = [];
  private bytesLog: { main: [number, number][]; other: [number, number][] } = {
    main: [],
    other: [],
  };
  script: Step[] = [];
  scriptStart = 0;
  caption: { index: number; text: string } | null = null;
  onLens?: (lens: Lens) => void;

  constructor(
    readonly seed = 7,
    mode: Strategy = "Full",
    hour = 19.5,
  ) {
    this.main = new StreetWorld(seed, mode, hour);
    this.other = new StreetWorld(seed, rival(mode), hour);
  }

  get mode() {
    return this.main.mode;
  }
  get rivalMode() {
    return this.other.mode;
  }

  setMode(m: Strategy) {
    // Picking the rival's strategy: swap the two runs, so every number keeps
    // belonging to the network that earned it. (Switching a run in place hands
    // one network's up-to-date signs and history to the other for a while.)
    if (m === this.other.mode) {
      [this.main, this.other] = [this.other, this.main];
      this.bytesLog = { main: this.bytesLog.other, other: this.bytesLog.main };
      return;
    }
    // Leaving StreetMesh for a middle strategy: StreetMesh becomes the rival,
    // so move its run across rather than rebuilding it from the other's state.
    if (rival(m) === this.main.mode) {
      [this.main, this.other] = [this.other, this.main];
      this.bytesLog = { main: this.bytesLog.other, other: this.bytesLog.main };
    }
    this.main.switchTo(m);
    this.other.switchTo(rival(m));
  }

  setHour(h: number) {
    this.main.hour = this.other.hour = h;
  }

  // Advance by real seconds; returns 0..1, how far the view sits between the
  // last two simulation steps (cars are drawn interpolated, so 1x looks smooth).
  advance(real: number) {
    if (!this.playing) return 1;
    this.acc += Math.min(real, 0.1) * this.speed;
    const rate = this.dayRun ? 0.1 : 0; // a day in 4 minutes
    this.main.clockRate = this.other.clockRate = rate;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.main.step();
      this.other.step();
      this.runScript();
    }
    this.collect();
    return this.acc / STEP;
  }

  // Both worlds get every action, so the comparison stays fair.
  apply(a: Omit<Action, "source"> & { source?: number }, note?: string) {
    const action = { source: a.ids[0] ?? 0, ...a } as Action;
    this.main.apply(action);
    this.other.apply(action);
    if (note) this.push("you", "You", note);
  }

  // ---------- user actions ----------
  breakSensor(id: number) {
    this.apply({ kind: "cut", ids: [id] }, `Broke the sensor at ${label(id)}`);
  }
  repair(id?: number) {
    this.apply(
      { kind: "restore", ids: id === undefined ? [] : [id] },
      id === undefined ? "Repaired every site" : `Repaired ${label(id)}`,
    );
  }
  sendCar(id: number) {
    const ok = this.main.traffic.free(id);
    if (!ok) return false;
    this.main.traffic.spawn(this.main.t, id);
    if (this.other.traffic.free(id)) this.other.traffic.spawn(this.other.t, id);
    this.push("you", "You", `Sent a car to ${label(id)}`);
    return true;
  }
  carLeaves(id: number) {
    this.apply(
      { kind: "leave", ids: [id] },
      `Asked the car in ${label(id)} to leave`,
    );
  }

  // ---------- the judge incident ----------
  playIncident() {
    const n = (k: number) => k; // 1st St north kerb bays 0..15
    const s = (k: number) => PER_SIDE + k; // 1st St south kerb
    const permit = [4, 5, 6, 7, 8, 9].map(n);
    const cut = [8, 9, 10, 11, 12].map(s);
    this.repair();
    this.script = [
      {
        at: 0,
        // Runs at whatever time the user is on: the clock holds still so the
        // incident plays against today's traffic, not a jump to the evening.
        caption: `${hhmm(this.main.hour)}: ${Math.round(100 * demand(this.main.hour))}% of bays are wanted right now, and every parked car sits on top of its own sensor's radio.`,
        run: () => {
          this.dayRun = false;
        },
        lens: "street",
      },
      {
        at: 8,
        caption: `A resurfacing permit is posted for ${label(permit[0])} to ${label(permit[5])}. StreetMesh moves its routes off those sensors before anyone digs.`,
        run: () => this.apply({ kind: "permit", ids: permit }),
        lens: "radio",
      },
      {
        at: 20,
        caption:
          "The crew digs. Six sensors go dark. StreetMesh lets their bays fall to unknown after 30 s; it never keeps calling them free.",
        run: () => this.apply({ kind: "trench", ids: permit }),
        lens: "street",
      },
      {
        at: 40,
        caption: `A cable cut takes out ${label(cut[0])} to ${label(cut[4])} too. Compare the strip: the rival network keeps promising bays that are full.`,
        run: () => this.apply({ kind: "cut", ids: cut }),
        lens: "radio",
      },
      {
        at: 75,
        caption:
          "Repairs done. The sensors report in and the signs fill back up.",
        run: () => this.apply({ kind: "restore", ids: [] }),
        lens: "street",
      },
      { at: 95, caption: "", run: () => (this.caption = null) },
    ];
    this.scriptStart = this.main.t;
    this.push("you", "You", "Started the judge incident on 1st St");
    this.runScript();
  }
  /** Incident progress for the panel: step number and seconds to the next one. */
  get incidentStep() {
    if (!this.caption || !this.script.length) return null;
    const next = this.script[0];
    if (!next.caption) return null; // the last step only clears the caption
    return {
      step: this.caption.index,
      of: this.caption.index + this.script.filter((s) => s.caption).length,
      next: Math.max(0, Math.ceil(next.at - (this.main.t - this.scriptStart))),
    };
  }
  stopIncident() {
    this.script = [];
    this.caption = null;
  }
  private runScript() {
    while (
      this.script.length &&
      this.main.t - this.scriptStart >= this.script[0].at
    ) {
      const step = this.script.shift()!;
      step.run();
      if (step.caption)
        this.caption = { index: 6 - this.script.length, text: step.caption };
      if (step.lens) this.onLens?.(step.lens);
    }
  }

  note(text: string) {
    this.push("info", "Note", text);
  }

  // ---------- read-outs ----------
  private push(tone: Tone, kind: string, text: string, t = this.main.t) {
    this.feed.unshift({ id: ++this.rowId, t, kind, text, tone });
    if (this.feed.length > 80) this.feed.length = 80;
  }

  private collect() {
    const ev = this.main.events;
    // events[] is trimmed from the front when it grows; re-sync if that happened.
    if (this.feedFrom > ev.length) this.feedFrom = 0;
    for (; this.feedFrom < ev.length; this.feedFrom++) {
      const e = ev[this.feedFrom];
      const tone = FEED[e.kind];
      if (tone) this.push(tone, e.kind, e.text, e.t);
      else if (e.kind === "Sign") {
        const late = /after (\d+\.\d) s/.exec(e.text);
        if (late && +late[1] > 3)
          this.push(+late[1] > DEADLINE ? "bad" : "info", "Late", e.text, e.t);
      }
    }
    for (const [key, w] of [
      ["main", this.main],
      ["other", this.other],
    ] as const) {
      const log = this.bytesLog[key];
      if (!log.length || w.t - log[log.length - 1][0] >= 1)
        log.push([w.t, w.bytes]);
      while (log.length > 2 && w.t - log[0][0] > 60) log.shift();
    }
  }

  metrics(w: StreetWorld): Metrics {
    let right = 0,
      unknown = 0;
    for (const b of bays) {
      const shown = w.belief.shown(b.id, w.t);
      const truth = w.traffic.occupied[b.id] ? "taken" : "free";
      if (shown === truth) right++;
      if (shown === "unknown") unknown++;
    }
    // Bay changes whose 30 s deadline has passed in the last two minutes.
    const recent = w.trials.filter(
      (t) => t.t <= w.t - DEADLINE && t.t > w.t - DEADLINE - 120,
    );
    const log = this.bytesLog[w === this.main ? "main" : "other"];
    const span = log.length > 1 ? log[log.length - 1][0] - log[0][0] : 0;
    return {
      right: (100 * right) / SENSORS,
      unknown,
      falseFree: w.falseSafe,
      onTime: recent.length
        ? (100 * recent.filter((t) => t.ok).length) / recent.length
        : null,
      circling: w.traffic.cars.filter(
        (c) => c.searches > 0 && c.parkedAt === null,
      ).length,
      load: span > 5 ? ((log[log.length - 1][1] - log[0][1]) / span) * 60 : 0,
    };
  }
}
