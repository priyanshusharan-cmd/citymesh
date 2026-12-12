import {
  type Action,
  type City,
  type Frame,
  type Run,
  type Strategy,
  type Alarm,
  type Observation,
  type Trial,
  type Stats,
  type EventRow,
  sensors,
  idle,
  nameOf,
  city,
} from "./model";
import { advertise, spare, coverage, send } from "../core/routing";
import { infer } from "./pressure";
import { measure } from "./measure";
import { near, linkLoss } from "./spatial";
export function simulate(
  seed: number,
  mode: Strategy,
  actions: Action[],
  c = city(seed),
): Run {
  const frames: Frame[] = [],
    down = new Set<number>(),
    fade = new Set<number>(),
    permits = new Set<number>();
  const history: number[][] = [],
    pending: { source: number; t: number }[] = [];
  const trials: Trial[] = [];
  let paths = advertise(c, down),
    bytes = 0,
    tx = 0,
    t = 0,
    previous = 0;
  const full = mode === "Full",
    diverse = full || mode === "Diverse";
  for (const [epoch, a] of [idle, ...actions].entries()) {
    const events: EventRow[] = [];
    if (epoch) t += a.seconds ?? 10;
    const log = (dt: number, kind: string, text: string, path?: number[]) =>
      events.push({
        t: +(t + dt).toFixed(3),
        kind,
        text,
        ...(path ? { path } : {}),
      });
    const src = a.source;
    if (!epoch)
      log(0, "Ready", "Two gateway floods established shortest paths");
    const outage = a.kind === "cut" || a.kind === "trench";
    if (outage) {
      for (const i of a.ids) down.add(i);
      log(0, "Outage", a.ids.map(nameOf).join(", ") + " offline");
    } else if (a.kind === "restore") {
      for (const i of a.ids) {
        down.delete(i);
        fade.delete(i);
        permits.delete(i);
      }
      log(0, "Restore", a.ids.map(nameOf).join(", ") + " returned");
    } else if (a.kind === "permit") {
      for (const i of a.ids) permits.add(i);
      log(0, "Permit", a.ids.length + " relays in a scheduled excavation");
    } else if (a.kind === "fade") {
      for (const i of a.ids) fade.add(i);
      log(0, "Fade", "High loss at " + a.ids.map(nameOf).join(", "));
    } else if (a.kind === "dip") log(0, "Demand", "District demand surge");
    const learned = history.filter((g, k) =>
      history
        .slice(0, k)
        .some((h) => g.filter((n) => h.includes(n)).length >= 3),
    );
    const old = paths;
    const fresh = advertise(c, down);
    const prepared =
      full && permits.size
        ? advertise(c, new Set([...down, ...permits]))
        : fresh;
    paths = fresh.map((p, i) => (prepared[i].length ? prepared[i] : p));
    if (full && a.kind === "permit")
      log(
        0.1,
        "Pre-heal",
        sensors.filter((i) => paths[i].join() != old[i].join()).length +
          " routes moved before digging",
      );
    const blocked = (p: number[]) => !p.length || p.some((n) => down.has(n));
    // A fault can only use a spare actually stored before the incident.
    function reserve(i: number) {
      return frames.at(-1)?.backup[i] ?? [];
    }
    const active: number[][] = [],
      delays: number[] = [],
      air = new Map<number, number>();
    const broken = sensors.filter(
      (i) => !down.has(i) && old[i].length && blocked(old[i]),
    );
    const elapsed = t - previous;
    previous = t;
    // Compact accounting of heartbeats, route ads, withdrawals and discovery.
    const live = c.sites.length - down.size;
    bytes += live * 12 * Math.floor(elapsed / 2);
    if (
      epoch === 0 ||
      outage ||
      a.kind === "restore" ||
      (full && a.kind === "permit")
    ) {
      bytes += paths.reduce(
        (sum, p) => sum + (p.length ? 14 + 2 * p.length : 0),
        0,
      );
      if (mode !== "Reactive") bytes += live * 20;
    }
    for (const i of sensors) {
      let p = paths[i],
        delay = 0;
      if (broken.includes(i)) {
        const alt = reserve(i);
        const saved = !blocked(alt);
        delay = saved ? 0.58 : 3.4 + 0.31 * Math.max(0, p.length - 1);
        if (saved) p = alt;
        else bytes += live * 16;
        if (i === src) {
          log(
            0.58,
            "ACK timeout",
            "Three attempts exhausted on the old route",
            old[i],
          );
          if (alt.length && !saved)
            log(0.59, "Shared loss", "Spare also intersects the cut", alt);
          if (p.length)
            log(
              delay,
              saved ? "Switchover" : "Discovery",
              saved
                ? "Fresh spare accepted"
                : "Replacement found by route flood",
              p,
            );
          else log(0.61, "Partition", "No usable route to either gateway");
        }
      }
      active[i] = p;
      delays[i] = delay;
    }
    if (outage) {
      if (a.ids.length >= 3) history.push(a.ids);
      log(
        6,
        "Heartbeat",
        broken.length +
          " broken route vectors aged out after three missed beacons",
      );
    }
    let recovery: number | null = broken.length
      ? Math.max(
          ...broken.filter((i) => active[i].length).map((i) => delays[i]),
        )
      : null;
    if (!Number.isFinite(recovery)) recovery = null;
    const leak = a.kind === "trench" || a.kind === "leak";
    const pressure = measure(
      c,
      leak ? src : null,
      a.kind === "dip",
      seed,
      epoch,
    );
    const observations: Observation[] = [];
    let alarm: Alarm | null = null;
    function transmit(i: number, at: number) {
      const packet = send(active[i], seed, epoch, linkLoss(fade), air, at);
      tx += packet.tx;
      if (packet.ok) return packet.time;
      if (active[i].length && mode !== "Reactive") {
        const alt = reserve(i);
        if (!blocked(alt) && alt.join() !== active[i].join()) {
          const retry = send(
            alt,
            seed,
            epoch + 200,
            linkLoss(fade),
            air,
            packet.time,
          );
          tx += retry.tx;
          if (retry.ok) {
            if (i === src)
              log(
                packet.time,
                "ACK retry",
                "Using alternate after link loss",
                alt,
              );
            active[i] = alt;
            return retry.time;
          }
        }
      }
      return null;
    }
    if (leak || a.kind === "dip") {
      // Local low-pressure switch on the strongest drop. Other sensors send
      // readings, never a hidden fault label. Urgent traffic goes first.
      const order = sensors
        .filter((i) => !down.has(i))
        .sort((a, b) => pressure[a] - pressure[b]);
      for (const i of order) {
        if (pressure[i] > 3.155) continue;
        const arrival = transmit(i, 0.12 + delays[i]);
        if (arrival === null) {
          if (pressure[i] < 2.5) {
            pending.push({ source: i, t });
            log(0.65, "Buffered", nameOf(i) + " queued for up to 10 minutes");
          }
          continue;
        }
        const row = { id: i, value: pressure[i], arrival };
        observations.push(row);
        if (pressure[i] < 2.5 && !alarm) {
          alarm = {
            type: "Direct",
            location: i,
            delay: arrival,
            evidence: [row],
          };
          log(
            arrival,
            "Direct",
            nameOf(i) + " critical pressure reported",
            active[i],
          );
        }
      }
      if (full && !alarm) {
        const sorted = observations.sort((a, b) => a.arrival - b.arrival);
        for (
          let k = Math.max(4, sorted.filter((x) => x.arrival <= 1.8).length);
          k <= sorted.length;
          k++
        ) {
          const result = infer(c, sorted.slice(0, k));
          if (result) {
            result.delay = Math.max(result.delay!, 1.885);
            alarm = result;
            break;
          }
        }
        if (alarm)
          log(
            alarm.delay!,
            "Inferred",
            "Pattern points to " +
              nameOf(alarm.location!) +
              " from " +
              alarm.evidence.length +
              " pressure drops",
          );
      }
      if (!alarm) {
        const bars = observations
          .filter((o) => o.arrival <= 5)
          .map((o) => o.value);
        const uniform =
          bars.length >= 4 &&
          Math.max(...bars) - Math.min(...bars) < 0.06 &&
          Math.max(...bars) < 2.99;
        alarm = {
          type: uniform ? "Clear" : "Unknown",
          location: null,
          delay: null,
          evidence: observations.slice(0, 8),
        };
        log(5, "No alert", "No qualifying evidence by deadline");
      }
      const ok =
        leak &&
        alarm.location === src &&
        alarm.delay !== null &&
        alarm.delay <= 5;
      trials.push({ source: src, t, real: leak, verdict: alarm, ok });
    }
    for (let k = pending.length - 1; k >= 0; k--) {
      const item = pending[k];
      if (item.t === t) continue;
      if (t - item.t >= 600) {
        pending.splice(k, 1);
        log(0, "Expired", nameOf(item.source) + " buffered alert expired");
        continue;
      }
      const d = transmit(item.source, delays[item.source] + 0.25);
      if (d !== null) {
        pending.splice(k, 1);
        log(
          d,
          "Replay",
          nameOf(item.source) + " historical report, deadline unchanged",
          active[item.source],
        );
      }
    }
    const cycles = Math.floor(t / 30) - Math.floor((t - elapsed) / 30);
    if (cycles) {
      const before = tx;
      for (const i of sensors) transmit(i, delays[i] + 0.5);
      tx += (cycles - 1) * (tx - before);
      log(0.5, "Telemetry", cycles + " reporting round(s) at 30 s intervals");
    }
    events.sort((a, b) => a.t - b.t);
    frames.push({
      t,
      action: a,
      down: [...down],
      permits: [...permits],
      fading: [...fade],
      learned,
      routes: paths,
      backup:
        mode === "Reactive"
          ? []
          : sensors.map((i) =>
              spare(c, paths[i], down, {
                diverse,
                groups: full ? learned : [],
              }),
            ),
      active: active[src] ?? paths[src] ?? [],
      events,
      pressure,
      watched: coverage(c, paths, near(c)),
      bytes,
      tx,
      buffer: pending.map((p) => p.source),
      recovery,
      trials: [...trials],
      alarm,
    });
  }
  return { seed, mode, frames };
}
export function stats(f: Frame): Stats {
  const leaks = f.trials.filter((r) => r.real),
    hits = leaks.filter((r) => r.ok);
  const inferred = f.trials.filter((r) => r.verdict.type === "Inferred"),
    correct = inferred.filter((r) => r.real && r.source === r.verdict.location);
  const ratio = (n: number, d: number) => (d ? (100 * n) / d : null);
  return {
    awareness: ratio(hits.length, leaks.length),
    direct: ratio(
      hits.filter((r) => r.verdict.type === "Direct").length,
      leaks.length,
    ),
    inferred: ratio(
      hits.filter((r) => r.verdict.type === "Inferred").length,
      leaks.length,
    ),
    coverage: f.watched.length / 1.2,
    falseSafe: 0,
    precision: ratio(correct.length, inferred.length),
    recall: ratio(
      correct.length,
      leaks.filter((r) => r.verdict.type !== "Direct").length,
    ),
    recovery: f.recovery,
    bytes: f.bytes,
    tx: f.tx,
    missed: leaks.length - hits.length,
    falseAlarms: f.trials.filter(
      (r) =>
        r.verdict.location !== null &&
        (!r.real || r.verdict.location !== r.source),
    ).length,
  };
}
