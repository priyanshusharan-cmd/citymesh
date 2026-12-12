import {
  city,
  losses,
  modes,
  noise,
  patterns,
  range,
  type Sample,
  type Pattern,
} from "./model";
import { simulate, stats } from "./engine";
export function sweep(
  first = 1,
  count = 20,
  conditions: readonly Pattern[] = patterns,
  progress?: (n: number) => void,
) {
  const results: Sample[] = [];
  for (const seed of range(count).map((n) => n + first)) {
    const c = city(seed),
      source = Math.floor(noise(seed, 71) * 120);
    for (const pattern of conditions)
      for (const loss of [0, 10, 20, 30, 40, 50]) {
        const ids = losses(c, seed, pattern, loss);
        for (const mode of modes) {
          const r = simulate(
            seed,
            mode,
            [
              { kind: "trench", source, ids },
              { kind: "dip", source, ids: [] },
            ],
            c,
          );
          const s = stats(r.frames[2]);
          results.push({
            ...s,
            scenario: "water",
            recovery: r.frames[1].recovery,
            seed,
            pattern,
            loss,
            mode,
          });
        }
      }
    progress?.((seed - first + 1) / count);
  }
  return results;
}
