import { city, modes, signature } from "../sim/model";
import { simulate, stats } from "../sim/engine";
const seed = Number(process.argv[2] ?? 42),
  c = city(seed);
for (const mode of modes) {
  const r = simulate(seed, mode, signature(c));
  console.log(mode, r.frames[0].routes[35], r.frames[0].backup[35]);
  for (const f of r.frames.slice(1))
    console.log(
      f.t,
      f.events.map((e) => e.kind),
      f.alarm?.type,
      f.alarm?.location,
      f.alarm?.delay,
    );
  console.log(stats(r.frames.at(-1)!));
}
