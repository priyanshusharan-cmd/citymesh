import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { simulate } from "../sim/engine";
import { city, signature, modes, idle } from "../sim/model";
import { sweep } from "../sim/research";
const archive = JSON.parse(readFileSync("recordings/judge.json", "utf8"));
test("published traces and all 1440 samples match the current engine", () => {
  const c = city(42);
  for (const [i, mode] of modes.entries())
    assert.deepEqual(simulate(42, mode, signature(c), c), archive.runs[i]);
  assert.equal(archive.samples.length, 1440);
  assert.deepEqual(sweep(), archive.samples);
});
test("restoration replay keeps a missed alert missed and does not duplicate it", () => {
  const frames = simulate(12, "HydraMesh", [
    { ...idle, kind: "trench", ids: [120, 121] },
    { ...idle, kind: "restore", ids: [120] },
    idle,
  ]).frames;
  assert.equal(frames[2].events.filter((e) => e.kind === "Replay").length, 1);
  assert.ok(!frames[3].events.some((e) => e.kind === "Replay"));
  assert.equal(frames[3].trials.length, 1);
  assert.equal(frames[3].trials[0].ok, false);
});
test("co-failure history affects only later actions", () => {
  const a = signature(city(42));
  const prefix = simulate(42, "HydraMesh", a),
    longer = simulate(42, "HydraMesh", [...a, ...a]);
  assert.deepEqual(prefix.frames, longer.frames.slice(0, prefix.frames.length));
});
