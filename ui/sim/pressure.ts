import {
  noise,
  sensors,
  type City,
  type Observation,
  type Alarm,
} from "./model";
// Synthetic, steady snapshot in bar. The common shift models demand.
// Only the forward model has access to the injected location.
export function measure(
  c: City,
  source: number | null,
  dip: boolean,
  seed: number,
  epoch: number,
) {
  return sensors.map(
    (i) =>
      +(
        3.2 -
        (dip ? 0.32 : 0.015 * Math.sin(epoch)) -
        (source === null ? 0 : 0.84 * Math.exp(-c.dist[source][i] / 2.65)) +
        (noise(seed, epoch, i, 17) - 0.5) * 0.036
      ).toFixed(3),
  );
}
export function infer(c: City, readings: Observation[]): Alarm | null {
  const sorted = [...readings].sort((a, b) => a.bar - b.bar);
  if (sorted.length < 4) return null;
  const typical =
    sorted.at(-1)!.bar < 2.99 && sorted.at(-1)!.bar - sorted[0].bar < 0.06
      ? sorted[Math.floor(sorted.length * 0.65)].bar
      : 3.2;
  const drops = sorted.filter((r) => typical - r.bar > 0.105).slice(0, 12);
  if (drops.length < 3) return null;
  // Compare relative pressure patterns against every candidate on the pipe graph.
  const scores = sensors
    .map((id) => {
      let err = 0;
      for (const row of sorted) {
        const predicted = 0.8 * Math.exp(-c.dist[id][row.id] / 2.8);
        err += (typical - row.bar - predicted) ** 2;
      }
      return { id, err };
    })
    .sort((a, b) => a.err - b.err);
  if (scores[0].err > 0.24 || scores[1].err - scores[0].err < 0.012)
    return null;
  return {
    type: "Inferred",
    location: scores[0].id,
    delay: Math.max(...readings.map((r) => r.arrival)) + 0.085,
    evidence: drops,
    fit: scores[0].err,
  };
}
