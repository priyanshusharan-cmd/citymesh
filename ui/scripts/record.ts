import { writeFileSync, mkdirSync } from "node:fs";
import { city, signature, modes } from "../sim/model";
import { water } from "../sim/water";
import { sweep } from "../sim/research";
const seed = 42,
  c = city(seed);
const runs = modes.map((mode) =>
  water.simulate(seed, mode, water.signature(c), c),
);
const samples = water.sweep(1, 20, undefined, (n) =>
  console.log(Math.round(n * 100) + "%"),
);
mkdirSync("recordings", { recursive: true });
writeFileSync(
  "recordings/judge.json",
  JSON.stringify({ version: 1, runs, samples }) + "\n",
);
console.log(samples.length, "trials written");
