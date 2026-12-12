import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  street,
  simulate,
  signature,
  stats,
  sweep,
  losses,
} from "../sim/street/index";
import { StreetWorld, demand } from "../sim/street/world";
import { SENSORS, GATEWAYS, bayOf, streetMesh } from "../sim/street/mesh";
import { Belief, FREE_FRESH } from "../sim/street/estimate";
import { lossLevels, patterns, strategies } from "../sim/street/types";

const run = simulate(42, "Full", signature());

test("street mesh: 96 bay sensors, two lamp-post gateways, every bay can reach one", () => {
  const m = streetMesh();
  assert.equal(m.sensors.length, SENSORS);
  assert.deepEqual(m.gateways, GATEWAYS);
  for (const i of m.sensors)
    assert.ok(m.radio[i].length >= 2, `bay ${i} has a spare neighbour`);
  for (const [u, list] of m.radio.entries())
    for (const v of list)
      assert.ok(m.radio[v].includes(u), "links are two-way");
  assert.ok(
    Math.abs(bayOf(0).x + bayOf(15).x) < 1e-9,
    "bays sit symmetric about the centre",
  );
});

test("same seed, same run: the street is bit reproducible", () => {
  assert.deepEqual(simulate(42, "Full", signature()), run);
  assert.notDeepEqual(
    simulate(43, "Full", signature()).frames.at(-1)!.trials,
    run.frames.at(-1)!.trials,
  );
});

test("StreetMesh never shows a long-taken bay as free, at any failure level", () => {
  for (const f of run.frames) assert.equal(f.falseSafe, 0);
  const rows = sweep(1, 2);
  assert.equal(
    rows.length,
    2 * patterns.length * lossLevels.length * strategies.length,
  );
  for (const r of rows.filter((r) => r.mode === "Full"))
    assert.equal(r.falseSafe, 0, `${r.pattern} ${r.loss}%`);
  // The baselines keep the last state forever, so they do show stale free bays.
  assert.ok(
    rows.filter((r) => r.mode !== "Full").some((r) => (r.falseSafe ?? 0) > 0),
  );
});

test("StreetMesh keeps more bay changes on time than every baseline with no failures", () => {
  const rows = sweep(1, 4, ["Scattered"]).filter((r) => r.loss === 0);
  const mean = (m: string) => {
    const v = rows.filter((r) => r.mode === m).map((r) => r.awareness ?? 0);
    return v.reduce((a, b) => a + b, 0) / v.length;
  };
  for (const m of ["Reactive", "Disjoint", "Diverse"])
    assert.ok(mean("Full") > mean(m), `Full beats ${m}`);
});

test("the sign logic never reads the street: estimate.ts imports no traffic or world state", () => {
  const src = readFileSync(
    new URL("../sim/street/estimate.ts", import.meta.url),
    "utf8",
  );
  const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
  for (const i of imports)
    assert.ok(!/traffic|world|index/.test(i), `estimate.ts imports ${i}`);
});

test("free expires to unknown, never stays free, when reports stop", () => {
  const b = new Belief(4, true);
  b.receive({ bay: 1, taken: false, stamp: 10 });
  assert.equal(b.shown(1, 10 + FREE_FRESH - 1), "free");
  assert.equal(b.shown(1, 10 + FREE_FRESH + 1), "unknown");
  assert.equal(b.shown(2, 50), "unknown");
  const old = new Belief(4, false);
  old.receive({ bay: 1, taken: false, stamp: 10 });
  assert.equal(
    old.shown(1, 1000),
    "free",
    "the baseline keeps the stale state",
  );
});

test("a dead sensor's bay changes count as misses", () => {
  const w = new StreetWorld(5, "Full", 19.5);
  const ids = [0, 1, 2, 3, 4, 5, 6, 7];
  w.apply({ kind: "cut", ids, source: 0 });
  w.run(240);
  const atDead = w.trials.filter((t) => ids.includes(t.source));
  assert.ok(atDead.length > 0, "cars kept using the dead bays");
  for (const t of atDead) assert.equal(t.ok, false);
});

test("evening peak is harder than 03:00 for the hop-count baseline", () => {
  const score = (hour: number) => {
    let ok = 0,
      n = 0;
    for (const seed of [1, 2, 3]) {
      const w = new StreetWorld(seed, "Reactive", hour);
      w.run(150);
      for (const t of w.trials) {
        n++;
        ok += Number(t.ok);
      }
    }
    return ok / n;
  };
  assert.ok(demand(19.5) > 0.9 && demand(3) < 0.35);
  assert.ok(score(19.5) < score(3));
});

test("cars park and leave on their own, and the network sees it", () => {
  const w = new StreetWorld(9, "Full", 12);
  w.run(200);
  assert.ok(
    w.traffic.parkedTrips > 10,
    `parked trips ${w.traffic.parkedTrips}`,
  );
  assert.ok(w.delivered > 100);
  for (const c of w.traffic.cars)
    for (const v of [c.x, c.z]) assert.ok(Number.isFinite(v));
});

test("scenario object matches the contract shape", () => {
  assert.equal(street.id, "street");
  assert.equal(street.deadline, 30);
  assert.equal(street.label(GATEWAYS[0]), "Lamp W");
  assert.equal(
    street.label(7),
    "CS-N08",
    "bays are numbered from 1 along the kerb",
  );
  const s = stats(run.frames.at(-1)!);
  assert.equal(s.falseAlarms, 0);
  assert.equal(s.inferred, null);
  assert.ok(s.awareness !== null && s.awareness > 0 && s.awareness <= 100);
  const m = street.mesh(1);
  assert.equal(losses(m, 1, "Scattered", 50).length, 48);
  assert.equal(new Set(losses(m, 1, "Corridor", 20)).size, 19);
});

test("recording on disk matches the engine", () => {
  const rec = JSON.parse(
    readFileSync(new URL("../recordings/street.json", import.meta.url), "utf8"),
  );
  for (const mode of strategies) {
    const r = simulate(rec.seed, mode, signature());
    assert.deepEqual(
      rec.runs[mode].map((f: { t: number; awareness: number | null }) => [
        f.t,
        f.awareness,
      ]),
      r.frames.map((f) => [f.t, stats(f).awareness]),
    );
  }
});
