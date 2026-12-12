import type { Scenario, WaterFrame } from "../core/types";
import { city, nameOf, signature, losses, type City } from "./model";
import { simulate, stats } from "./engine";
import { sweep } from "./research";
export const water: Scenario<WaterFrame> = {
  id: "water",
  name: "HydraMesh",
  subject: "leak",
  deadline: 5,
  label: nameOf,
  mesh: city,
  signature: (mesh) => signature(mesh as City),
  simulate: (seed, mode, actions, mesh) =>
    simulate(seed, mode, actions, mesh as City | undefined),
  stats,
  losses: (mesh, seed, pattern, pct) =>
    losses(mesh as City, seed, pattern, pct),
  sweep,
};
