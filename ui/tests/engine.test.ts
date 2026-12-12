import test from "node:test";
import assert from "node:assert/strict";
import { city, signature, idle, modes, losses, patterns } from "../sim/model";
import { simulate, stats } from "../sim/engine";
import { sweep } from "../sim/research";
import { recommend, advertise, coverage } from "../sim/routing";
const c = city(42),
  seq = signature(c),
  run = simulate(42, "HydraMesh", seq);
test("bit reproducible twin topology and judge log", () => {
  assert.deepEqual(city(42), c);
  assert.deepEqual(run, simulate(42, "HydraMesh", seq));
  assert.notDeepEqual(city(2).radio, c.radio);
  assert.equal(c.pipes.length, 120);
  assert.equal(c.radio.length, 122);
});
test("shared street defeats disjoint spare, diverse route survives, full cut inferred", () => {
  const ordinary = simulate(42, "Disjoint", seq);
  assert.ok(ordinary.frames[1].events.some((e) => e.kind === "Shared loss"));
  assert.ok(ordinary.frames[1].alarm!.delay! > 5);
  const [start, cut, isolated, restored] = run.frames;
  assert.ok(cut.events.some((e) => e.kind === "Switchover"));
  assert.deepEqual(cut.active, start.backup[35]);
  assert.equal(cut.alarm?.type, "Direct");
  assert.equal(isolated.active.length, 0);
  assert.equal(isolated.alarm?.type, "Inferred");
  assert.equal(isolated.alarm?.location, 35);
  assert.ok(
    isolated.alarm!.evidence.every(
      (e) => !isolated.down.includes(e.id) && e.id !== 35,
    ),
  );
  assert.equal(stats(isolated).awareness, 100);
  assert.equal(restored.buffer.length, 0);
  assert.ok(restored.events.some((e) => e.kind === "Replay"));
});
test("every vector is loop-free, has physical edges and avoids failed relays", () => {
  for (const pattern of patterns)
    for (const mode of modes) {
      const f = simulate(42, mode, [
        { ...idle, kind: "cut", ids: losses(c, 42, pattern, 40) },
      ]).frames[1];
      for (const p of [...f.routes, ...f.backup]) {
        assert.equal(new Set(p).size, p.length);
        if (p.length) assert.ok(p.at(-1)! >= 120);
        p.forEach((i, k) => {
          assert.ok(!f.down.includes(i));
          if (k) assert.ok(c.radio[i].includes(p[k - 1]));
        });
      }
    }
});
test("total silence and dead detector counted, replay cannot change deadline", () => {
  const r = simulate(42, "HydraMesh", [
    { ...idle, kind: "trench", ids: [120, 121] },
    { ...idle, seconds: 600 },
    { ...idle, kind: "restore", ids: [120, 121] },
  ]);
  assert.equal(r.frames[1].alarm?.type, "Unknown");
  assert.equal(r.frames[1].watched.length, 0);
  assert.ok(r.frames[2].events.some((e) => e.kind === "Expired"));
  assert.equal(stats(r.frames[3]).missed, 1);
  const dead = simulate(42, "Reactive", [
    { ...idle, kind: "trench", ids: [35] },
  ]);
  assert.equal(stats(dead.frames[1]).missed, 1);
});
test("pre-heal shifts routes, uniform drop suppressed, recurring cuts learned", () => {
  const r = simulate(42, "HydraMesh", [
    { ...seq[0], kind: "permit" },
    ...seq,
    ...seq,
    { ...idle, kind: "dip" },
  ]);
  assert.ok(!r.frames[1].routes[35].some((i) => seq[0].ids.includes(i)));
  assert.equal(r.frames.at(-1)?.alarm?.type, "Clear");
  assert.ok(r.frames.at(-1)!.learned.length);
});
test("advisor prediction agrees with restoring the selected relay", () => {
  const ids = losses(c, 42, "Targeted", 40),
    best = recommend(c, ids)[0];
  const restored = coverage(
    c,
    advertise(c, new Set(ids.filter((i) => i !== best.id))),
  );
  assert.equal(
    restored.length - coverage(c, advertise(c, new Set(ids))).length,
    best.gain,
  );
});
test("experiment matrix has four matched strategies for each setting", () => {
  const rows = sweep(2, 1);
  assert.equal(rows.length, 72);
  assert.equal(
    rows.filter((r) => r.pattern === "Scattered" && r.loss === 30).length,
    4,
  );
});
