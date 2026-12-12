import { noise, sensors, type City } from "./model";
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
