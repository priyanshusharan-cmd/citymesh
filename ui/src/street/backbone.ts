// The city-wide mesh around the parking district:
//   - an in-ground sensor in every parking bay across the city (roads.ts cityBays),
//     each hopping kerb-to-kerb to the nearest radio unit;
//   - radio units on poles along every road, relaying to
//   - three fibre uplink masts.
// The district's two lamp-post gateways hand their reports to it too.
//
// Illustrative only. The simulation and every number on screen cover the 96
// bays and two gateways of the parking district; nothing here is measured.
// It shows where the district sits in a city-wide network.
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
const CYAN = new THREE.Color("#42e8ff");
const STEP = 36;
const HOP = 44; // radio range between pole units
const Y = 5.6; // pole unit height
const SY = 0.06; // in-ground sensor height
const UPLINKS: [number, number][] = [
  [0, -126],
  [-176, 80],
  [176, 80],
];
const GATEWAYS: [number, number][] = [
  [-46.6, -8.4],
  [46.6, -8.4],
];

export class Backbone {
  readonly group = new THREE.Group();
  private pos: THREE.Vector3[] = []; // pole units, gateways, uplinks, then sensors
  private parent: number[] = [];
  private firstSensor = 0;
  private links: THREE.LineSegments;
  private units: THREE.InstancedMesh;
  private packets: THREE.InstancedMesh;
  private trips: { path: number[]; k: number; f: number }[] = [];
  private m = new THREE.Matrix4();
  private weight = 0.35;

  constructor() {
    const near = (v: number, list: number[], r: number) =>
      list.some((c) => Math.abs(v - c) < r);
    const poles: [number, number][] = [];
    for (const z of [...STREET_Z, ...RING]) {
      const off = (STREET_Z.includes(z) ? KERB : ringHalf(z)) + SIDE - 0.6;
      for (let x = -SPAN; x <= SPAN; x += STEP)
        if (!near(x, CROSS, 12) && !(STREET_Z.includes(z) && Math.abs(x) < 60))
          poles.push([x, z + off]);
    }
    for (const x of CROSS)
      for (let z = -SPAN; z <= SPAN; z += STEP)
        if (!near(z, [...STREET_Z, ...RING], 14))
          poles.push([x + CROSS_HALF + SIDE - 0.6, z]);
    const firstGateway = poles.length;
    const firstUplink = firstGateway + GATEWAYS.length;
    for (const [x, z] of [...poles, ...GATEWAYS, ...UPLINKS])
      this.pos.push(new THREE.Vector3(x, Y, z));
    this.firstSensor = this.pos.length;
    for (const b of cityBays) this.pos.push(new THREE.Vector3(b.x, SY, b.z));
    const n = this.pos.length;
    const flat = (i: number, j: number) =>
      Math.hypot(this.pos[i].x - this.pos[j].x, this.pos[i].z - this.pos[j].z);

    // Pole network: every pair in range; routes breadth-first from the uplinks.
    const adj: number[][] = this.pos.map(() => []);
    for (let i = 0; i < this.firstSensor; i++)
      for (let j = i + 1; j < this.firstSensor; j++)
        if (flat(i, j) <= HOP) {
          adj[i].push(j);
          adj[j].push(i);
        }
    this.parent = this.pos.map(() => -1);
    const queue = UPLINKS.map((_, k) => firstUplink + k);
    const seen = new Set(queue);
    while (queue.length) {
      const i = queue.shift()!;
      for (const j of adj[i])
        if (!seen.has(j)) {
          seen.add(j);
          this.parent[j] = i;
          queue.push(j);
        }
    }
    // Sensors: straight to a pole unit when one is close, otherwise to the
    // neighbouring sensor that is nearer one: a chain along the kerb.
    const toPole = (i: number) => {
      let best = -1,
        d = Infinity;
      for (let j = 0; j < firstGateway; j++) {
        const dd = flat(i, j);
        if (dd < d) [best, d] = [j, dd];
      }
      return { best, d };
    };
    const reach = Array.from({ length: n }, (_, i) =>
      i >= this.firstSensor ? toPole(i) : { best: -1, d: 0 },
    );
    for (let i = this.firstSensor; i < n; i++) {
      if (reach[i].d < 14) {
        this.parent[i] = reach[i].best;
        continue;
      }
      let next = -1;
      for (let j = this.firstSensor; j < n; j++)
        if (
          j !== i &&
          flat(i, j) < 7 &&
          reach[j].d < reach[i].d &&
          (next < 0 || reach[j].d < reach[next].d)
        )
          next = j;
      this.parent[i] = next >= 0 ? next : reach[i].best;
    }

    const pts: number[] = [];
    for (let i = 0; i < this.firstSensor; i++)
      for (const j of adj[i])
        if (j > i) pts.push(...this.pos[i].toArray(), ...this.pos[j].toArray());
    for (let i = this.firstSensor; i < n; i++)
      pts.push(...this.pos[i].toArray(), ...this.pos[this.parent[i]].toArray());
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    this.links = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({
        color: "#42e8ff",
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        fog: false,
      }),
    );

    // Poles with a small radio box; uplinks are tall lattice masts.
    const geo: THREE.BufferGeometry[] = [];
    poles.forEach(([x, z]) =>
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
      new THREE.MeshBasicMaterial({
        color: "#42e8ff",
        toneMapped: false,
        fog: false,
      }),
      this.firstSensor,
    );
    for (let i = 0; i < this.firstSensor; i++) {
      const mast = i >= firstUplink;
      const p = this.pos[i];
      this.units.setMatrixAt(
        i,
        this.m.compose(
          new THREE.Vector3(p.x, mast ? 16.3 : Y + 0.2, p.z),
          new THREE.Quaternion(),
          new THREE.Vector3(mast ? 2.2 : 1, mast ? 1.4 : 1, mast ? 2.2 : 1),
        ),
      );
    }
    // Sensor discs set into each bay, like the district's.
    const discs = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.05, 16),
      new THREE.MeshBasicMaterial({ color: "#42e8ff", toneMapped: false }),
      n - this.firstSensor,
    );
    for (let i = this.firstSensor; i < n; i++)
      discs.setMatrixAt(
        i - this.firstSensor,
        this.m.makeTranslation(this.pos[i].x, 0.04, this.pos[i].z),
      );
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
    this.group.add(this.links, poleMesh, this.units, discs, this.packets);
  }

  /** A report's journey: most start at a bay sensor, the rest at a pole unit. */
  private trip(k: number) {
    const sensors = this.pos.length - this.firstSensor;
    const r = noise(91, k);
    const start =
      r < 0.75
        ? this.firstSensor + Math.floor(noise(92, k) * sensors)
        : Math.floor(noise(93, k) * (this.firstSensor - 5));
    const path = [start];
    while (this.parent[path[path.length - 1]] >= 0 && path.length < 60)
      path.push(this.parent[path[path.length - 1]]);
    return { path, k: 0, f: noise(94, k) };
  }

  /** lensWeight: how much the network matters in this lens (0 hidden .. 1 the subject). */
  update(dt: number, lensWeight: number, night: number) {
    this.weight += (lensWeight - this.weight) * Math.min(1, dt * 5);
    const w = this.weight;
    (this.links.material as THREE.LineBasicMaterial).opacity =
      (0.1 + 0.8 * w) * (0.75 + 0.25 * night);
    // Deep blue reads against the pale daytime city; cyan glows at night.
    (this.links.material as THREE.LineBasicMaterial).color
      .set("#1450c8")
      .lerp(CYAN, night);
    this.units.visible = w > 0.05;
    this.packets.visible = w > 0.15;
    (this.packets.material as THREE.MeshBasicMaterial).opacity = w;
    this.trips.forEach((t, i) => {
      if (t.path.length < 2 || t.k >= t.path.length - 1) {
        this.trips[i] = this.trip(i * 7919 + Math.floor(performance.now()));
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
