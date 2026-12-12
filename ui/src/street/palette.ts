// Every colour in the street view comes from the six contract colours
// (CONTRACT.md section 7). Scene surfaces are mixes of them, so the 3D street
// and the panels read as one system.
import { Color } from "three";

export const C = {
  night: "#050C15",
  cyan: "#42E8FF",
  blue: "#247BFF",
  green: "#3DE6AD",
  amber: "#FFB454",
  red: "#FF535F",
} as const;

// mix(a, b, t): a at t = 0, b at t = 1. White is allowed only as a tint target.
export function mix(a: string, b: string, t: number) {
  return new Color(a).lerp(new Color(b), t);
}

export const scene = {
  ground: mix(C.night, C.cyan, 0.05),
  asphalt: mix(C.night, C.cyan, 0.09),
  lane: mix(C.night, C.cyan, 0.13),
  sidewalk: mix(C.night, C.cyan, 0.17),
  kerb: mix(C.night, C.cyan, 0.32),
  marking: mix(C.night, "#ffffff", 0.55),
  building: [0.2, 0.24, 0.28, 0.32, 0.22, 0.26].map((t) =>
    mix(C.night, C.blue, t).lerp(new Color(C.cyan), 0.08),
  ),
  roofline: mix(C.night, C.cyan, 0.4),
  glass: mix(C.night, C.blue, 0.18),
  tyre: mix(C.night, "#000000", 0.5),
  pole: mix(C.night, C.cyan, 0.35),
  cone: new Color(C.amber),
  dug: mix(C.night, C.amber, 0.18),
};

// Car paint: desaturated tints of the palette, so the cars read as real cars
// without bringing in a new hue.
export const paints = [
  mix(C.night, "#ffffff", 0.82), // white
  mix(C.night, "#ffffff", 0.55), // silver
  mix(C.night, "#ffffff", 0.22), // graphite
  mix(C.night, C.blue, 0.55), // blue
  mix(C.night, C.cyan, 0.45), // teal
  mix(C.night, C.red, 0.5), // maroon
  mix(C.night, C.amber, 0.55), // bronze
  mix(C.night, C.green, 0.35), // dark green
];
