// Traffic signals at the junctions the simulated cars drive through.
// A light is a pure function of the clock, so a run with the same seed always
// meets the same reds: the browser and the headless sweep stay identical.
//
// One cycle, 44 s, the same at every junction but shifted so eastbound traffic
// meets a "green wave":
//   east-west green 0-17, amber 17-20, all red 20-22,
//   north-south green 22-39, amber 39-42, all red 42-44.
// Pedestrians cross a road only while that road is red, and only when they
// have time to finish before it turns green again.

export const SIGNAL_X = [-120, -54, 54, 120]; // cross roads with signals on the parking streets
export const CYCLE = 44;
export const STOP_BACK = 4; // stop line this far before the junction box, behind the zebra

export type Light = "green" | "amber" | "red";

/** Seconds into the cycle at a junction. */
export function phase(x: number, t: number) {
  const offset = (x + 120) / 9; // a car at 9 m/s meets the next green
  return (((t + offset) % CYCLE) + CYCLE) % CYCLE;
}

/** The light shown to traffic travelling east-west ("ew") or north-south ("ns"). */
export function light(axis: "ew" | "ns", x: number, t: number): Light {
  const u = phase(x, t);
  if (axis === "ew") return u < 17 ? "green" : u < 20 ? "amber" : "red";
  return u >= 22 && u < 39 ? "green" : u >= 39 && u < 42 ? "amber" : "red";
}

/** May a pedestrian start across the east-west road ("ew") or the north-south one now? */
export function walk(across: "ew" | "ns", x: number, t: number) {
  const u = phase(x, t);
  return across === "ew" ? u >= 22 && u < 33 : u >= 0 && u < 10;
}
