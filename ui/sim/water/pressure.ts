import type { City, Observation, Alarm } from "./model";
export function infer(c: City, readings: Observation[]): Alarm | null {
  const sorted = [...readings].sort((a, b) => a.value - b.value);
  if (sorted.length < 4) return null;
  const typical =
    sorted.at(-1)!.value < 2.99 && sorted.at(-1)!.value - sorted[0].value < 0.06
      ? sorted[Math.floor(sorted.length * 0.65)].value
      : 3.2;
  const drops = sorted.filter((r) => typical - r.value > 0.105).slice(0, 12);
  if (drops.length < 3) return null;
  // Compare relative pressure patterns against every candidate on the pipe graph.
  const scores = c.sensors
    .map((id) => {
      let err = 0;
      for (const row of sorted) {
        const predicted = 0.8 * Math.exp(-c.dist[id][row.id] / 2.8);
        err += (typical - row.value - predicted) ** 2;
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
