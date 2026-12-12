import {
  coverage as coreCoverage,
  recommend as coreRecommend,
} from "./core/routing";
import { near } from "./water/spatial";
import type { City } from "./water/model";
export { advertise, spare, send } from "./core/routing";
export const coverage = (c: City, paths: number[][]) =>
  coreCoverage(c, paths, near(c));
export const recommend = (c: City, failed: number[]) =>
  coreRecommend(c, failed, near(c));
