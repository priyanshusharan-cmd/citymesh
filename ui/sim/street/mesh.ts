// StreetMesh layout: three parallel streets, parking bays along both kerbs.
// Scale: 1 scene unit = 1 metre. x runs east, z runs south, y is up.
// The geometry is stylised (Commercial Street area, Bengaluru), not a survey.
import type { Mesh, MeshSite } from "../core";

// Named on a New York-style grid: numbered streets one way, avenues across.
export const STREETS = ["1st St", "2nd St", "3rd St"];
export const AVENUES = ["1st Ave", "2nd Ave"]; // the cross roads, west and east
export const STREET_Z = [-26, 0, 26]; // street centre lines
export const PER_SIDE = 16; // bays per kerb
export const BAY_LEN = 5.5; // parallel bay length
export const ROAD_HALF = 4; // kerb to centre line
export const BAY_DEPTH = 2.4;
export const LANE_OFFSET = 2; // lane centre from street centre
export const SENSORS = STREETS.length * 2 * PER_SIDE; // 96
export const GATEWAYS = [SENSORS, SENSORS + 1]; // lamp posts west and east
export const END_X = (PER_SIDE / 2) * BAY_LEN; // 44: where the bays stop
export const CROSS_X = 54; // cross roads at both ends
export const GATEWAY_RANGE = 36; // lamp-post radio sits 6 m up, so it reaches further
export const SENSOR_RANGE = 12; // in-ground sensor radio

// India drives on the left. Facing east (+x), left is -z, so eastbound cars use
// the north lane and park on the north kerb (side 0); westbound use the south.
export type Bay = {
  id: number;
  street: number;
  side: 0 | 1; // 0 north kerb (eastbound), 1 south kerb (westbound)
  k: number; // 0..15 west to east
  x: number;
  z: number;
  lane: number; // z of the lane that serves this kerb
  dir: 1 | -1; // travel direction of that lane
};

export function bayOf(id: number): Bay {
  const street = Math.floor(id / (2 * PER_SIDE));
  const side = (Math.floor(id / PER_SIDE) % 2) as 0 | 1;
  const k = id % PER_SIDE;
  const sign = side === 0 ? -1 : 1;
  return {
    id,
    street,
    side,
    k,
    x: -END_X + BAY_LEN * (k + 0.5),
    z: STREET_Z[street] + sign * (ROAD_HALF + BAY_DEPTH / 2),
    lane: STREET_Z[street] + sign * LANE_OFFSET,
    dir: side === 0 ? 1 : -1,
  };
}

export const bays: Bay[] = Array.from({ length: SENSORS }, (_, i) => bayOf(i));
export const zoneOf = (id: number) => Math.floor(id / PER_SIDE); // one kerb = one risk zone
export const bayId = (street: number, side: number, k: number) =>
  street * 2 * PER_SIDE + side * PER_SIDE + k;

export function label(id: number) {
  // Gateways: the lamp posts on 1st Ave (GW1) and 2nd Ave (GW2).
  if (id === GATEWAYS[0]) return "GW1";
  if (id === GATEWAYS[1]) return "GW2";
  const b = bays[id];
  // Compact sensor ID, e.g. "3N04": 3rd St, north kerb, bay 4.
  return `${b.street + 1}${b.side ? "S" : "N"}${String(b.k + 1).padStart(2, "0")}`;
}

// Radio links. In-ground sensors reach about 12 m: two bays along the kerb and
// the bay straight across the road. Buildings block the gaps between streets
// except at the two end crossings and the mid-block lane (bays 7 and 8).
export function streetMesh(): Mesh {
  const sites: MeshSite[] = bays.map((b) => ({
    id: b.id,
    x: b.x,
    z: b.z,
    zone: zoneOf(b.id),
    kind: "sensor",
  }));
  sites.push(
    { id: GATEWAYS[0], x: -CROSS_X, z: 0, zone: -1, kind: "gateway" },
    { id: GATEWAYS[1], x: CROSS_X, z: 0, zone: -1, kind: "gateway" },
  );
  const radio: number[][] = sites.map(() => []);
  const link = (i: number, j: number) => {
    if (radio[i].includes(j)) return;
    radio[i].push(j);
    radio[j].push(i);
  };
  const crossing = (k: number) =>
    k <= 1 || k >= PER_SIDE - 2 || k === 7 || k === 8;
  for (const a of bays)
    for (const b of bays) {
      if (b.id <= a.id) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      const sameStreet = a.street === b.street;
      if (sameStreet && d <= SENSOR_RANGE) link(a.id, b.id);
      // Facing kerbs of neighbouring streets, only where no building is between.
      const facing =
        Math.abs(a.street - b.street) === 1 &&
        a.k === b.k &&
        crossing(a.k) &&
        ((a.street < b.street && a.side === 1 && b.side === 0) ||
          (a.street > b.street && a.side === 0 && b.side === 1));
      if (facing) link(a.id, b.id);
    }
  for (const g of GATEWAYS)
    for (const b of bays) {
      const s = sites[g];
      if (Math.hypot(s.x - b.x, s.z - b.z) <= GATEWAY_RANGE) link(g, b.id);
    }
  return {
    sites,
    radio,
    sensors: bays.map((b) => b.id),
    gateways: [...GATEWAYS],
  };
}
