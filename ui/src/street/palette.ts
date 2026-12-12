// Two colour systems, on purpose:
// - Data (sensors, routes, packets, signs, roadwork, every panel) uses only the
//   six contract colours (CONTRACT.md section 7), so state always reads the same.
// - The world (ground, buildings, trees, cars) uses quiet natural materials, so
//   the city looks like a city and the data marks stand out against it.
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

const hex = (h: string) => new Color(h);

export const scene = {
  sky: hex("#b9d3e6"),
  skyNight: hex("#16284a"),
  grass: hex("#86ad5f"),
  grassDark: hex("#6f9a4e"),
  plaza: hex("#cfc8bb"),
  asphalt: hex("#55595f"),
  lane: hex("#62666c"),
  sidewalk: hex("#c9c2b5"),
  kerb: hex("#e2ddd2"),
  marking: hex("#f4f2ea"),
  facade: [
    "#ece2cf", // cream
    "#e8c49e", // peach
    "#c9775a", // brick
    "#a9c0a3", // sage
    "#b4c8d6", // pale blue
    "#f1efe8", // white
    "#d9a66b", // ochre
    "#d6cbe0", // lilac
  ].map(hex),
  roof: [hex("#a3a49f"), hex("#8e908c"), hex("#b8a99a")],
  tiles: ["#b5563a", "#8f3b2e", "#5f6f7d", "#4f7a52", "#3f5f86", "#a0644a"].map(
    hex,
  ),
  trim: hex("#f3efe6"),
  plinth: hex("#7d7a74"),
  water: hex("#7fb6cf"),
  path: hex("#d9cfb8"),
  rail: hex("#3a3f45"),
  ac: hex("#e4e6e3"),
  solar: hex("#25375c"),
  flowers: [
    "#e8425a",
    "#f5c542",
    "#f2f2f2",
    "#d96fb0",
    "#f08a3c",
    "#8f6fd9",
  ].map(hex),
  wood: hex("#8a5a3a"),
  glassTint: [hex("#ffffff"), hex("#dfe9f2"), hex("#d6e6e0")],
  tank: hex("#24272b"), // the black rooftop water tank of every Bengaluru building
  awning: [
    "#c8473d",
    "#2f6fa8",
    "#3f8a55",
    "#e0a43a",
    "#7b4f9e",
    "#e4e0d6",
  ].map(hex),
  shopGlass: hex("#33414d"),
  trunk: hex("#6b4b34"),
  leaf: [hex("#4f8a3c"), hex("#5e9a44"), hex("#3f7a37"), hex("#6aa24c")],
  glass: hex("#2c3a46"),
  tyre: hex("#1b1d20"),
  pole: hex("#5d646b"),
  cone: new Color(C.amber),
  dug: hex("#7a5a3e"),
};

// Car paint: the colours you actually see parked on Commercial Street.
export const paints = [
  "#f2f2ee", // white
  "#f2f2ee", // white again: it's the most common car colour
  "#b9bcbf", // silver
  "#4a4f55", // grey
  "#1f2226", // black
  "#b8322b", // red
  "#2d5ea8", // blue
  "#e2b23a", // yellow
  "#3c7a4e", // green
  "#7a2f3a", // maroon
].map(hex);
