// Pedestrians. Scenery only. Each one walks round the corners of a signalled
// junction, crossing at the zebras. They step out only in their walk phase,
// which is when the road they cross has a red (sim/street/signals.ts), and the
// phase leaves time to finish before that road turns green. Through cars also
// stop for anyone in their path (ambient.ts), so nobody is ever driven through.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { noise } from "../../sim/core";
import { walk } from "../../sim/street/signals";
import { signalled, type Junction } from "./roads";

const MAX = 64;
const CLOTHES = [
  "#c8473d",
  "#2f6fa8",
  "#e0a43a",
  "#3f8a55",
  "#f1efe8",
  "#7b4f9e",
  "#1f2226",
  "#d9719a",
  "#4aa3a8",
  "#a0644a",
].map((c) => new THREE.Color(c));
const SKIN = ["#8d5a3b", "#6b4329", "#a8714a", "#c08a5e"].map(
  (c) => new THREE.Color(c),
);

type Person = {
  j: Junction;
  corner: number; // 0..3, the corner they stand at or walk from
  turn: 1 | -1; // which way round the junction
  mode: "wait" | "cross";
  t: number; // progress across, 0..1
  speed: number; // m/s
  until: number; // earliest sim time to leave the corner
  x: number;
  z: number;
  heading: number;
  step: number; // walk cycle
};

// Corners in walking order: (-,-), (-,+), (+,+), (+,-).
const SIGNS: [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, 1],
  [1, -1],
];
const cornerAt = (j: Junction, c: number): [number, number] => [
  j.x + SIGNS[c][0] * (j.hx + 1.8),
  j.z + SIGNS[c][1] * (j.hz + 1.8),
];

export class People {
  readonly group = new THREE.Group();
  readonly walkers: { x: number; z: number }[] = []; // those on the road, for drivers
  private list: Person[] = [];
  private body: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);

  constructor() {
    // The junctions nearest the parking streets get the people.
    const near = signalled.filter(
      (j) => Math.abs(j.x) <= 120 && Math.abs(j.z) <= 72,
    );
    let k = 0;
    for (const j of near)
      for (let n = 0; n < 3; n++, k++) {
        const corner = Math.floor(noise(51, k) * 4);
        const [x, z] = cornerAt(j, corner);
        this.list.push({
          j,
          corner,
          turn: noise(52, k) > 0.5 ? 1 : -1,
          mode: "wait",
          t: 0,
          speed: 1.5 + 0.35 * noise(53, k),
          until: noise(54, k) * 20,
          x: x + (noise(55, k) - 0.5) * 1.2,
          z: z + (noise(56, k) - 0.5) * 1.2,
          heading: 0,
          step: noise(57, k) * 6,
        });
      }
    this.body = new THREE.InstancedMesh(
      mergeGeometries([
        new THREE.CylinderGeometry(0.2, 0.15, 0.85, 8)
          .translate(0, 0.43, 0)
          .toNonIndexed(),
        new THREE.CylinderGeometry(0.25, 0.21, 0.62, 8)
          .translate(0, 1.15, 0)
          .toNonIndexed(),
      ]),
      new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      MAX,
    );
    this.head = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.14, 10, 8).translate(0, 1.62, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.7 }),
      MAX,
    );
    this.list.forEach((_, i) => {
      this.body.setColorAt(
        i,
        CLOTHES[Math.floor(noise(58, i) * CLOTHES.length)],
      );
      this.head.setColorAt(i, SKIN[Math.floor(noise(59, i) * SKIN.length)]);
    });
    this.body.castShadow = true;
    this.group.add(this.body, this.head);
  }

  update(dt: number, t: number, reduced: boolean) {
    this.walkers.length = 0;
    this.list.forEach((p, i) => {
      const next = (p.corner + p.turn + 4) % 4;
      // Legs 0-1 and 2-3 cross the east-west road; 1-2 and 3-0 the cross road.
      const across =
        (Math.min(p.corner, next) === 0 && Math.max(p.corner, next) === 3) ||
        (Math.min(p.corner, next) === 1 && Math.max(p.corner, next) === 2)
          ? "ns"
          : "ew";
      const [ax, az] = cornerAt(p.j, p.corner);
      const [bx, bz] = cornerAt(p.j, next);
      if (
        p.mode === "wait" &&
        dt > 0 &&
        t >= p.until &&
        walk(across, p.j.x, t)
      ) {
        p.mode = "cross";
        p.t = 0;
      }
      if (p.mode === "cross") {
        const len = Math.hypot(bx - ax, bz - az);
        p.t += (p.speed * dt) / len;
        p.x = ax + (bx - ax) * Math.min(1, p.t);
        p.z = az + (bz - az) * Math.min(1, p.t);
        p.heading = Math.atan2(bz - az, bx - ax);
        p.step += dt * p.speed * 4.2;
        this.walkers.push({ x: p.x, z: p.z });
        if (p.t >= 1) {
          p.mode = "wait";
          p.corner = next;
          // Linger a little at the kerb before the next crossing.
          p.until = t + 2 + noise(60, i, Math.floor(t)) * 14;
          p.x = bx + (noise(61, i, Math.floor(t)) - 0.5) * 1.2;
          p.z = bz + (noise(62, i, Math.floor(t)) - 0.5) * 1.2;
          p.heading += (Math.PI / 2) * p.turn;
        }
      }
      const bob =
        p.mode === "cross" && !reduced ? Math.abs(Math.sin(p.step)) * 0.05 : 0;
      this.q.setFromAxisAngle(this.up, -p.heading + Math.PI / 2);
      this.m.compose(
        new THREE.Vector3(p.x, bob, p.z),
        this.q,
        new THREE.Vector3(1, 1, 1),
      );
      this.body.setMatrixAt(i, this.m);
      this.head.setMatrixAt(i, this.m);
    });
    this.body.count = this.head.count = this.list.length;
    this.body.instanceMatrix.needsUpdate = true;
    this.head.instanceMatrix.needsUpdate = true;
  }
}
