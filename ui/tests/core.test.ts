import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import {
  advertise,
  spare,
  coverage,
  recommend,
  send,
  type Mesh,
} from "../sim/core";
test("routing handles non-water meshes and scenario callbacks", () => {
  const mesh: Mesh = {
    sites: Array.from({ length: 4 }, (_, id) => ({
      id,
      x: id,
      z: 0,
      zone: id,
      kind: id === 3 ? "gateway" : "sensor",
    })),
    sensors: [0, 1, 2],
    gateways: [3],
    radio: [
      [1, 2],
      [0, 3],
      [0, 3],
      [1, 2],
    ],
  };
  const paths = advertise(mesh, new Set());
  assert.deepEqual(paths[0], [0, 1, 3]);
  assert.deepEqual(
    spare(mesh, paths[0], new Set(), { diverse: true, groups: [] }),
    [0, 2, 3],
  );
  const near = (i: number, connected: (j: number) => boolean) =>
    i === 0 && connected(2);
  const blocked = advertise(mesh, new Set([1, 0]));
  assert.deepEqual(coverage(mesh, blocked, near), [0, 2]);
  assert.ok(recommend(mesh, [0, 1], near).every((r) => r.gain >= 0));
  assert.equal(send(paths[0], 1, 0, () => 1, new Map(), 0).ok, false);
  assert.equal(send(paths[0], 1, 0, () => 0, new Map(), 0).ok, true);
  assert.deepEqual(advertise({ ...mesh, gateways: [] }, new Set()), [
    [],
    [],
    [],
    [],
  ]);
});
test("water inference has no runtime imports from truth or the leak forward model", () => {
  const source = readFileSync("sim/water/pressure.ts", "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext },
  }).outputText;
  assert.ok(!/\bimport\b|\brequire\s*\(/.test(output));
  assert.ok(!/\bmeasure\s*\(|truth|signature\s*\(/.test(output));
});
