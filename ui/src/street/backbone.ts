// The city-wide mesh around the parking district: small radio units on poles
// along every road, relaying to three fibre uplink masts. The district's two
// lamp-post gateways hand their reports to it.
//
// Illustrative only. The simulation and every number on screen cover the 96
// bays and two gateways of the parking district; nothing here is measured.
// It is shown so the viewer sees where the district sits in a city network.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { noise } from "../../sim/core";
import { STREET_Z } from "../../sim/street/mesh";
import { CROSS, CROSS_HALF, KERB, RING, ringHalf, SIDE } from "./roads";

const SPAN = 216;
const STEP = 36;
const HOP = 44; // radio range between units
const Y = 5.6;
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
  private nodes: [number, number][] = [];
  private parent: number[] = [];
  private links: THREE.LineSegments;
  private units: THREE.InstancedMesh;
  private packets: THREE.InstancedMesh;
  private trips: { path: number[]; k: number; f: number }[] = [];
  private m = new THREE.Matrix4();
  private weight = 0.35;

  constructor() {
    const near = (x: number, list: number[], r: number) =>
      list.some((c) => Math.abs(x - c) < r);
    // Units along the east-west roads (outside the parking district, which has its own sensors)...
    for (const z of [...STREET_Z, ...RING]) {
      const off = (STREET_Z.includes(z) ? KERB : ringHalf(z)) + SIDE - 0.6;
      for (let x = -SPAN; x <= SPAN; x += STEP)
        if (!near(x, CROSS, 12) && !(STREET_Z.includes(z) && Math.abs(x) < 60))
          this.nodes.push([x, z + off]);
    }
    // ...and the north-south ones.
    for (const x of CROSS)
      for (let z = -SPAN; z <= SPAN; z += STEP)
        if (!near(z, [...STREET_Z, ...RING], 14))
          this.nodes.push([x + CROSS_HALF + SIDE - 0.6, z]);
    const firstGateway = this.nodes.length;
    this.nodes.push(...GATEWAYS);
    const firstUplink = this.nodes.length;
    this.nodes.push(...UPLINKS);

    // Links: every pair in range. Routes: breadth-first from the uplinks.
    const n = this.nodes.length;
    const adj: number[][] = this.nodes.map(() => []);
    const pts: number[] = [];
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const [ax, az] = this.nodes[i],
          [bx, bz] = this.nodes[j];
        if (Math.hypot(ax - bx, az - bz) > HOP) continue;
        adj[i].push(j);
        adj[j].push(i);
        pts.push(ax, Y, az, bx, Y, bz);
      }
    this.parent = this.nodes.map(() => -1);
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
    const poles: THREE.BufferGeometry[] = [];
    this.nodes.forEach(([x, z], i) => {
      if (i >= firstGateway && i < firstUplink) return; // gateways are the district's lamp posts
      const mast = i >= firstUplink;
      const h = mast ? 16 : Y;
      poles.push(
        new THREE.CylinderGeometry(mast ? 0.25 : 0.06, mast ? 0.5 : 0.08, h, 6)
          .translate(x, h / 2, z)
          .toNonIndexed(),
      );
      if (mast)
        for (const y of [10, 13, 15.5])
          poles.push(
            new THREE.BoxGeometry(2.2, 0.12, 0.12)
              .translate(x, y, z)
              .toNonIndexed(),
          );
    });
    const poleMesh = new THREE.Mesh(
      mergeGeometries(poles),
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
      n,
    );
    this.nodes.forEach(([x, z], i) => {
      const mast = i >= firstUplink;
      this.units.setMatrixAt(
        i,
        this.m.compose(
          new THREE.Vector3(x, mast ? 16.3 : Y + 0.2, z),
          new THREE.Quaternion(),
          new THREE.Vector3(mast ? 2.2 : 1, mast ? 1.4 : 1, mast ? 2.2 : 1),
        ),
      );
    });
    this.packets = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.6, 8, 6),
      new THREE.MeshBasicMaterial({
        color: "#9ff4ff",
        toneMapped: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
      70,
    );
    this.packets.frustumCulled = false;
    for (let k = 0; k < 70; k++) this.trips.push(this.trip(k, firstUplink));
    this.group.add(this.links, poleMesh, this.units, this.packets);
  }

  private trip(k: number, firstUplink: number) {
    const start = Math.floor(noise(91, k, this.trips.length) * firstUplink);
    const path = [start];
    while (this.parent[path[path.length - 1]] >= 0 && path.length < 40)
      path.push(this.parent[path[path.length - 1]]);
    return { path, k: 0, f: noise(92, k) };
  }

  /** weight: how much the backbone matters in this lens (0 hidden .. 1 the subject). */
  update(dt: number, lensWeight: number, night: number) {
    this.weight += (lensWeight - this.weight) * Math.min(1, dt * 5);
    const w = this.weight;
    (this.links.material as THREE.LineBasicMaterial).opacity =
      (0.1 + 0.8 * w) * (0.75 + 0.25 * night);
    this.units.visible = w > 0.05;
    this.packets.visible = w > 0.15;
    (this.packets.material as THREE.MeshBasicMaterial).opacity = w;
    const firstUplink = this.nodes.length - UPLINKS.length;
    this.trips.forEach((t, i) => {
      if (t.path.length < 2 || t.k >= t.path.length - 1) {
        this.trips[i] = this.trip(
          i + Math.floor(performance.now()),
          firstUplink,
        );
        return;
      }
      const [ax, az] = this.nodes[t.path[t.k]],
        [bx, bz] = this.nodes[t.path[t.k + 1]];
      t.f += (dt * 26) / Math.max(1, Math.hypot(bx - ax, bz - az));
      if (t.f >= 1) {
        t.f = 0;
        t.k++;
      }
      this.packets.setMatrixAt(
        i,
        this.m.makeTranslation(
          ax + (bx - ax) * t.f,
          Y + 0.2,
          az + (bz - az) * t.f,
        ),
      );
    });
    this.packets.instanceMatrix.needsUpdate = true;
  }
}
