// The live street: two copies of the same street (same seed, same events), one
// run by the strategy on screen and one by its rival, stepped together so the
// metric strip can compare them second by second.
import { StreetWorld, STEP, DEADLINE } from "../../sim/street/world";
import { bays, label, PER_SIDE, SENSORS, STREETS } from "../../sim/street/mesh";
import type { Action, Strategy } from "../../sim/core";

export const NAMES: Record<Strategy, string> = {
  Reactive: "Basic reroute",
  Disjoint: "One spare route",
  Diverse: "Spare on another street",
  Full: "StreetMesh",
};
const rival = (m: Strategy): Strategy => (m === "Full" ? "Reactive" : "Full");

export type Metrics = {
  right: number; // % of bays whose sign state equals the street
  unknown: number; // bays shown as unknown
  falseFree: number; // bays taken > 30 s that the sign still calls free
  onTime: number | null; // % of recent bay changes on the sign within 30 s
  circling: number; // drivers driving round looking for a bay
  load: number; // radio bytes per minute
};

export type Kerb = {
  free: number;
  unknown: number;
  truthFree: number;
  wrong: number;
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
  lens?: "street" | "radio" | "signs";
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
  private timers: { at: number; run: () => void }[] = [];
  script: Step[] = [];
  scriptStart = 0;
  caption: { index: number; text: string } | null = null;
  onLens?: (lens: "street" | "radio" | "signs") => void;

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
      for (const tm of this.timers.slice())
        if (this.main.t >= tm.at) {
          this.timers = this.timers.filter((x) => x !== tm);
          tm.run();
        }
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

  later(seconds: number, run: () => void) {
    this.timers.push({ at: this.main.t + seconds, run });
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
  roadwork(id: number, count: number) {
    const offset = id % PER_SIDE;
    const start = Math.max(
      0,
      Math.min(PER_SIDE - count, offset - Math.floor((count - 1) / 2)),
    );
    const ids = Array.from(
      { length: count },
      (_, i) => id - offset + start + i,
    );
    this.apply(
      { kind: "permit", ids },
      `Posted a roadwork permit for ${label(ids[0])} to ${label(ids[ids.length - 1])}; digging starts in 20 s`,
    );
    this.later(20, () =>
      this.apply(
        { kind: "trench", ids },
        `Crew started digging at ${label(ids[0])} to ${label(ids[ids.length - 1])}`,
      ),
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
    const n = (k: number) => k; // Commercial St north kerb bays 0..15
    const s = (k: number) => PER_SIDE + k; // Commercial St south kerb
    const permit = [4, 5, 6, 7, 8, 9].map(n);
    const cut = [8, 9, 10, 11, 12].map(s);
    this.repair();
    this.timers = [];
    this.script = [
      {
        at: 0,
        caption:
          "19:30, evening peak. Nine in ten bays are taken, and every parked car sits on top of its own sensor's radio.",
        run: () => {
          this.setHour(19.5);
          this.dayRun = false;
        },
        lens: "street",
      },
      {
        at: 14,
        caption: `A resurfacing permit is posted for ${label(permit[0])} to ${label(permit[5])}. StreetMesh moves its routes off those sensors before anyone digs.`,
        run: () => this.apply({ kind: "permit", ids: permit }),
        lens: "radio",
      },
      {
        at: 34,
        caption:
          "The crew digs. Six sensors go dark. StreetMesh lets their bays fall to unknown after 30 s; it never keeps calling them free.",
        run: () => this.apply({ kind: "trench", ids: permit }),
        lens: "signs",
      },
      {
        at: 64,
        caption: `A cable cut takes out ${label(cut[0])} to ${label(cut[4])} too. Compare the strip: the rival network keeps promising bays that are full.`,
        run: () => this.apply({ kind: "cut", ids: cut }),
        lens: "signs",
      },
      {
        at: 104,
        caption:
          "Repairs done. The sensors report in and the signs fill back up.",
        run: () => this.apply({ kind: "restore", ids: [] }),
        lens: "street",
      },
      { at: 134, caption: "", run: () => (this.caption = null) },
    ];
    this.scriptStart = this.main.t;
    this.push("you", "You", "Started the judge incident on Commercial St");
    this.runScript();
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

  kerbs(w: StreetWorld): Kerb[] {
    return Array.from({ length: STREETS.length * 2 }, (_, z) => {
      const k = w.belief.kerb(z, w.t);
      let truthFree = 0,
        wrong = 0;
      for (let i = z * PER_SIDE; i < (z + 1) * PER_SIDE; i++) {
        if (!w.traffic.occupied[i] && !w.traffic.closed.has(i)) truthFree++;
        if (w.traffic.occupied[i] && w.belief.shown(i, w.t) === "free") wrong++;
      }
      return { free: k.free, unknown: k.unknown, truthFree, wrong };
    });
  }
}
