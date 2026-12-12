// Writes recordings/street.json: the judge incident under all four strategies,
// so the demo can show numbers from a run even before the live engine loads.
// Run from ui/: npx tsx sim/street/record.ts
import { writeFileSync, mkdirSync } from "node:fs";
import { simulate, signature, stats } from "./index";
import { strategies } from "./types";

const seed = 42;
const runs = Object.fromEntries(
  strategies.map((mode) => [
    mode,
    simulate(seed, mode, signature()).frames.map((f) => {
      const s = stats(f);
      return {
        t: f.t,
        action: f.action.kind,
        awareness: s.awareness,
        coverage: s.coverage,
        falseSafe: f.falseSafe,
        missed: s.missed,
        bytes: f.bytes,
        recovery: f.recovery,
      };
    }),
  ]),
);
mkdirSync(new URL("../../recordings/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../../recordings/street.json", import.meta.url),
  JSON.stringify(
    { scenario: "street", seed, actions: signature(), runs },
    null,
    1,
  ) + "\n",
);
console.log("wrote recordings/street.json");
