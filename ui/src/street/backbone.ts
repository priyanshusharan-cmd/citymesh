// The city-wide mesh, and the problem statement on a city scale:
// nodes fail, the mesh heals, and we measure how much of the city is still heard.
//
//   - a sensor in every parking bay across the city (roads.ts cityBays);
//   - radio units on poles along every road;
//   - three fibre uplink masts, plus the district's two lamp-post gateways.
//
// Healing: every report follows the shortest working path (fewest hops) to an
// uplink. When nodes fail the paths are recomputed over what is left, so a
// sensor whose route broke is re-routed through its neighbours if any path
// survives. A re-routed link flashes green; a sensor with no path left is
// amber (cut off), a failed node red.
//
// Measuring: "sensors still heard" = working sensors with a path to an uplink,
// out of all sensors (a failed sensor counts as not heard). The curve compares
// this healing mesh with the same mesh frozen on its day-one routes, from 0 to
// 50% of nodes failed, averaged over 8 random failure orders. It is computed
// from this graph when the page loads; it is a connectivity model, separate
// from the district simulation that produces the sign and delivery stats.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { noise } from "../../sim/core";
import { STREET_Z } from "../../sim/street/mesh";
import {
  CROSS,
  CROSS_HALF,
  KERB,
  RING,
  ringHalf,
  SIDE,
  cityBays,
} from "./roads";

const SPAN = 216;
const STEP = 36;
const HOP = 62; // pole to pole radio range: enough to bridge a junction
const KERB_HOP = 14; // reach the opposite kerb on the wider ring roads
const UP_HOP = 24; // sensor to a pole unit
const Y = 5.6;
const SY = 0.06;
const UPLINKS: [number, number][] = [
  [0, -126],
  [-176, 80],
  [176, 80],
];
const GATEWAYS: [number, number][] = [
  [-46.6, -8.4],
  [46.6, -8.4],
];
const OK = new THREE.Color("#42e8ff");
const CUT = new THREE.Color("#ffb454");
const DEAD = new THREE.Color("#ff535f");
const HEAL = new THREE.Color("#3de6ad");
const WHITE = new THREE.Color("#ffffff");

export type MeshStats = {
  heard: number;
  sensors: number;
  down: number;
  rerouted: number;
};
export type CurvePoint = { failed: number; healing: number; frozen: number };

export class Backbone {
  readonly group = new THREE.Group();
  readonly curve: CurvePoint[];
  stats: MeshStats = { heard: 1, sensors: 0, down: 0, rerouted: 0 };
  private pos: THREE.Vector3[] = [];
  private adj: number[][] = [];
  private failable: number[] = []; // poles and sensors; uplinks and gateways stay up
  private firstSensor = 0;
  private firstUplink = 0;
  private parent: number[] = [];
  private dayOne: number[] = [];
  private dead = new Set<number>();
  private flash = new Map<number, number>(); // node -> time its new link flashes until
  private network = new THREE.Group();
  private edges: [number, number][] = [];
  private links: THREE.LineSegments;
  private lines: THREE.LineSegments;
  private networkNodes: THREE.InstancedMesh;
  private units: THREE.InstancedMesh;
  private discs: THREE.InstancedMesh;
  private packets: THREE.InstancedMesh;
  private trips: { path: number[]; k: number; f: number }[] = [];
  private m = new THREE.Matrix4();
  private weight = 0.35;
  private clock = 0;
  private dirty = true;
  private linksDirty = true;

  constructor() {
    const near = (v: number, list: number[], r: number) =>
      list.some((c) => Math.abs(v - c) < r);
    const poles: { x: number; z: number; axis: "x" | "z"; road: number }[] = [];
    for (const z of [...STREET_Z, ...RING]) {
      const districtStreet = STREET_Z.includes(z);
      const off = (districtStreet ? KERB : ringHalf(z)) + SIDE - 0.6;
      for (const side of [-1, 1])
        for (let x = -SPAN + (side === -1 ? STEP / 2 : 0); x <= SPAN; x += STEP)
          if (!near(x, CROSS, 12) && !(districtStreet && Math.abs(x) < 60))
            poles.push({ x, z: z + side * off, axis: "x", road: z });
    }
    for (const x of CROSS)
      for (const side of [-1, 1])
        for (let z = -SPAN + (side === -1 ? STEP / 2 : 0); z <= SPAN; z += STEP)
          if (!near(z, [...STREET_Z, ...RING], 14))
            poles.push({
              x: x + side * (CROSS_HALF + SIDE - 0.6),
              z,
              axis: "z",
              road: x,
            });
    const firstGateway = poles.length;
    this.firstUplink = firstGateway + GATEWAYS.length;
    for (const { x, z } of poles) this.pos.push(new THREE.Vector3(x, Y, z));
    for (const [x, z] of [...GATEWAYS, ...UPLINKS])
      this.pos.push(new THREE.Vector3(x, Y, z));
    this.firstSensor = this.pos.length;
    for (const b of cityBays) this.pos.push(new THREE.Vector3(b.x, SY, b.z));
    const n = this.pos.length;
    this.failable = [
      ...Array(firstGateway).keys(),
      ...Array.from(
        { length: n - this.firstSensor },
        (_, k) => this.firstSensor + k,
      ),
    ];

    // Radio links: pole-pole, sensor-sensor along the kerb, sensor-pole.
    this.adj = this.pos.map(() => []);
    const flat = (i: number, j: number) =>
      Math.hypot(this.pos[i].x - this.pos[j].x, this.pos[i].z - this.pos[j].z);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const si = i >= this.firstSensor,
          sj = j >= this.firstSensor;
        const a = poles[i];
        const b = poles[j];
        // Links along roads reach farther than handoffs between roads.
        const alongRoad = a && b && a.axis === b.axis && a.road === b.road;
        const poleRange = a && b && !alongRoad ? 38 : HOP;
        const range = si && sj ? KERB_HOP : si || sj ? UP_HOP : poleRange;
        if (flat(i, j) <= range) {
          this.adj[i].push(j);
          this.adj[j].push(i);
          this.edges.push([i, j]);
        }
      }
    this.parent = this.route(new Set());
    this.dayOne = [...this.parent];
    this.curve = this.measure();

    this.links = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(this.edges.length * 6), 3),
      ),
      new THREE.LineBasicMaterial({
        color: WHITE,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      }),
    );
    this.links.frustumCulled = false;

    this.lines = new THREE.LineSegments(
      new THREE.BufferGeometry()
        .setAttribute(
          "position",
          new THREE.BufferAttribute(new Float32Array(n * 6), 3),
        )
        .setAttribute(
          "color",
          new THREE.BufferAttribute(new Float32Array(n * 6), 3),
        ),
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        fog: false,
      }),
    );
    this.lines.frustumCulled = false;

    const geo: THREE.BufferGeometry[] = [];
    poles.forEach(({ x, z }) =>
      geo.push(
        new THREE.CylinderGeometry(0.06, 0.08, Y, 6)
          .translate(x, Y / 2, z)
          .toNonIndexed(),
      ),
    );
    for (const [x, z] of UPLINKS) {
      geo.push(
        new THREE.CylinderGeometry(0.25, 0.5, 16, 6)
          .translate(x, 8, z)
          .toNonIndexed(),
      );
      for (const y of [10, 13, 15.5])
        geo.push(
          new THREE.BoxGeometry(2.2, 0.12, 0.12)
            .translate(x, y, z)
            .toNonIndexed(),
        );
    }
    const poleMesh = new THREE.Mesh(
      mergeGeometries(geo),
      new THREE.MeshStandardMaterial({
        color: "#6b7178",
        metalness: 0.5,
        roughness: 0.5,
      }),
    );
    poleMesh.castShadow = true;
    this.units = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.34, 0.42, 0.22),
      new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }),
      this.firstSensor,
    );
    for (let i = 0; i < this.firstSensor; i++) {
      const mast = i >= this.firstUplink;
      const p = this.pos[i];
      this.units.setMatrixAt(
        i,
        this.m.compose(
          new THREE.Vector3(p.x, mast ? 16.3 : Y + 0.2, p.z),
          new THREE.Quaternion(),
          new THREE.Vector3(mast ? 2.2 : 1, mast ? 1.4 : 1, mast ? 2.2 : 1),
        ),
      );
      this.units.setColorAt(i, OK);
    }
    this.discs = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.05, 16),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      n - this.firstSensor,
    );
    for (let i = this.firstSensor; i < n; i++) {
      this.discs.setMatrixAt(
        i - this.firstSensor,
        this.m.makeTranslation(this.pos[i].x, 0.04, this.pos[i].z),
      );
      this.discs.setColorAt(i - this.firstSensor, OK);
    }
    this.networkNodes = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.28, 8, 6),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      n,
    );
    for (let i = 0; i < n; i++) {
      const p = this.pos[i];
      this.networkNodes.setMatrixAt(i, this.m.makeTranslation(p.x, p.y, p.z));
      this.networkNodes.setColorAt(i, OK);
    }
    this.packets = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      new THREE.MeshBasicMaterial({
        color: "#9ff4ff",
        toneMapped: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
      120,
    );
    this.packets.frustumCulled = false;
    for (let k = 0; k < 120; k++) this.trips.push(this.trip(k));
    this.network.add(this.links, this.lines, this.networkNodes, this.packets);
    this.group.add(poleMesh, this.units, this.discs, this.network);
    this.heal();
  }

  private isUplink(j: number) {
    return j >= this.firstUplink && j < this.firstSensor;
  }

  /** Fewest-hop routes to the nearest uplink, over the nodes still up. */
  private route(dead: Set<number>) {
    const parent = this.pos.map(() => -1);
    const queue: number[] = [];
    for (let j = this.firstUplink; j < this.firstSensor; j++) queue.push(j);
    const seen = new Set(queue);
    for (let h = 0; h < queue.length; h++)
      for (const j of this.adj[queue[h]])
        if (!seen.has(j) && !dead.has(j)) {
          seen.add(j);
          parent[j] = queue[h];
          queue.push(j);
        }
    return parent;
  }

  /** Share of all sensors that are up and have a working path to an uplink. */
  private heardShare(dead: Set<number>, parent: number[]) {
    let heard = 0;
    for (let i = this.firstSensor; i < this.pos.length; i++) {
      if (dead.has(i)) continue;
      let j = i,
        ok = true;
      for (let steps = 0; !this.isUplink(j); steps++) {
        j = parent[j];
        // A frozen route breaks at its first failed hop.
        if (j < 0 || dead.has(j) || steps > 500) {
          ok = false;
          break;
        }
      }
      if (ok) heard++;
    }
    return heard / (this.pos.length - this.firstSensor);
  }

  /** The order nodes fail in, for one random seed. */
  private order(seed: number) {
    return [...this.failable].sort(
      (a, b) => noise(140 + seed, a) - noise(140 + seed, b),
    );
  }

  private measure(): CurvePoint[] {
    const out: CurvePoint[] = [];
    const SEEDS = 8;
    for (let f = 0; f <= 50; f += 5) {
      let healing = 0,
        frozen = 0;
      for (let s = 0; s < SEEDS; s++) {
        const dead = new Set(
          this.order(s).slice(0, Math.round((f / 100) * this.failable.length)),
        );
        healing += this.heardShare(dead, this.route(dead));
        frozen += this.heardShare(dead, this.dayOne);
      }
      out.push({
        failed: f,
        healing: (100 * healing) / SEEDS,
        frozen: (100 * frozen) / SEEDS,
      });
    }
    return out;
  }

  /** Fail this share (0..0.5) of the city's nodes, in seed 0's random order. */
  setFailure(share: number) {
    this.dead = new Set(
      this.order(0).slice(0, Math.round(share * this.failable.length)),
    );
    this.heal();
  }

  /** Break or repair the node nearest a ground point; false if none is close. */
  toggleNear(p: THREE.Vector3, repair: boolean) {
    let best = -1,
      d = 3.5;
    for (const i of this.failable) {
      const dd = Math.hypot(this.pos[i].x - p.x, this.pos[i].z - p.z);
      if (dd < d) [best, d] = [i, dd];
    }
    if (best < 0) return false;
    if (repair) this.dead.delete(best);
    else this.dead.add(best);
    this.heal();
    return true;
  }

  private heal() {
    const before = this.parent;
    this.parent = this.route(this.dead);
    let rerouted = 0;
    this.parent.forEach((p, i) => {
      if (p >= 0 && before[i] >= 0 && p !== before[i]) {
        this.flash.set(i, this.clock + 2.5);
        rerouted++;
      }
    });
    this.stats = {
      heard: this.heardShare(this.dead, this.parent),
      sensors: this.pos.length - this.firstSensor,
      down: this.dead.size,
      rerouted,
    };
    this.dirty = true;
    this.linksDirty = true;
  }

  private trip(k: number) {
    const sensors = this.pos.length - this.firstSensor;
    const start =
      noise(91, k) < 0.75
        ? this.firstSensor + Math.floor(noise(92, k) * sensors)
        : Math.floor(noise(93, k) * (this.firstUplink - 2));
    const path = [start];
    if (this.dead.has(start)) return { path, k: 0, f: 0 };
    while (this.parent[path[path.length - 1]] >= 0 && path.length < 80)
      path.push(this.parent[path[path.length - 1]]);
    return { path, k: 0, f: noise(94, k) };
  }

  /** lensWeight: how much the mesh matters in this lens (0 faint .. 1 the subject). */
  update(dt: number, lensWeight: number, lift: number) {
    this.clock += dt;
    this.weight += (lensWeight - this.weight) * Math.min(1, dt * 5);
    const w = this.weight;
    this.network.visible = lensWeight === 1;
    this.network.position.y = lift;
    const mat = this.lines.material as THREE.LineBasicMaterial;
    mat.opacity = Math.min(1, 0.3 + 0.65 * w);
    this.units.visible = w > 0.05;
    this.packets.visible = this.network.visible && w > 0.15;
    (this.packets.material as THREE.MeshBasicMaterial).opacity = w;

    if (this.network.visible && this.linksDirty) {
      const positions = this.links.geometry.getAttribute("position");
      let k = 0;
      for (const [i, j] of this.edges) {
        if (this.dead.has(i) || this.dead.has(j)) continue;
        const a = this.pos[i];
        const b = this.pos[j];
        positions.setXYZ(k++, a.x, a.y, a.z);
        positions.setXYZ(k++, b.x, b.y, b.z);
      }
      this.links.geometry.setDrawRange(0, k);
      positions.needsUpdate = true;
      this.linksDirty = false;
    }

    // Route links: one per node with a route, flashing green just after a re-route.
    let flashing = false;
    for (const t of this.flash.values())
      if (t > this.clock - 0.1) flashing = true;
    if (this.dirty || flashing) {
      const P = this.lines.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      const C = this.lines.geometry.getAttribute(
        "color",
      ) as THREE.BufferAttribute;
      let k = 0;
      this.parent.forEach((p, i) => {
        if (p < 0 || this.dead.has(i)) return;
        const a = this.pos[i],
          b = this.pos[p];
        const c = (this.flash.get(i) ?? 0) > this.clock ? HEAL : WHITE;
        P.setXYZ(k, a.x, a.y, a.z);
        P.setXYZ(k + 1, b.x, b.y, b.z);
        C.setXYZ(k, c.r, c.g, c.b);
        C.setXYZ(k + 1, c.r, c.g, c.b);
        k += 2;
      });
      this.lines.geometry.setDrawRange(0, k);
      P.needsUpdate = C.needsUpdate = true;
      for (let i = 0; i < this.pos.length; i++) {
        const color = this.dead.has(i)
          ? DEAD
          : this.parent[i] < 0 && !this.isUplink(i)
            ? CUT
            : OK;
        this.networkNodes.setColorAt(i, color);
        if (i < this.firstSensor) this.units.setColorAt(i, color);
        else this.discs.setColorAt(i - this.firstSensor, color);
      }
      this.networkNodes.instanceColor!.needsUpdate = true;
      this.units.instanceColor!.needsUpdate = true;
      this.discs.instanceColor!.needsUpdate = true;
      this.dirty = false;
    }

    if (!this.packets.visible) return;
    this.trips.forEach((t, i) => {
      if (t.path.length < 2 || t.k >= t.path.length - 1) {
        this.trips[i] = this.trip(i * 7919 + Math.floor(this.clock * 10));
        this.packets.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        return;
      }
      const a = this.pos[t.path[t.k]],
        b = this.pos[t.path[t.k + 1]];
      t.f += (dt * 26) / Math.max(1, a.distanceTo(b));
      if (t.f >= 1) {
        t.f = 0;
        t.k++;
      }
      this.packets.setMatrixAt(
        i,
        this.m.makeTranslation(
          a.x + (b.x - a.x) * t.f,
          a.y + (b.y - a.y) * t.f + 0.2,
          a.z + (b.z - a.z) * t.f,
        ),
      );
    });
    this.packets.instanceMatrix.needsUpdate = true;
  }
}
