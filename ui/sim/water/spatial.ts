import type { Near, LinkLoss } from "../core/types";
import type { City } from "./model";
export const near =
  (c: City): Near =>
  (i, connected) =>
    c.pipes[i].some(connected);
export const linkLoss =
  (fading: Set<number>): LinkLoss =>
  (u, v) =>
    fading.has(u) || fading.has(v) ? 0.74 : 0.045;
