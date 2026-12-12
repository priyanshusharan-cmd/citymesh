import {
  city,
  losses,
  modes,
  type Action,
  type Pattern,
  noise,
} from "../../sim/model";
import { water } from "../../sim/water";

import { recommend } from "../../sim/routing";
type Job = {
  seed: number;
  actions: Action[];
  study?: { count: number; pattern?: Pattern };
  trial?: { loss: number; pattern: Pattern };
  failed?: number[];
};
self.onmessage = ({ data }: { data: Job }) => {
  try {
    const { seed, actions, study, trial, failed } = data;
    if (study) {
      const samples = water.sweep(
        seed,
        study.count,
        study.pattern ? [study.pattern] : undefined,
        (progress) => self.postMessage({ progress }),
      );
      self.postMessage({ samples });
    } else {
      const c = water.mesh(seed) as ReturnType<typeof city>;
      if (failed) {
        self.postMessage({ advice: recommend(c, failed) });
        return;
      }
      if (trial) {
        const source = Math.floor(noise(seed, 71) * 120);
        actions.push(
          {
            kind: "trench",
            source,
            ids: losses(c, seed, trial.pattern, trial.loss),
          },
          { kind: "dip", source, ids: [] },
        );
      }
      self.postMessage({
        runs: modes.map((mode) => water.simulate(seed, mode, actions, c)),
      });
    }
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
