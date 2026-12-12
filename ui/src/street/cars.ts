// Cars, drawn with instancing: one draw call per car part, however many cars
// are on the street. Poses come from the simulation; this file only adds what a
// viewer reads as "a real car": lights, wheels, body pitch and the settle.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Car } from "../../sim/street/traffic";
import { C, paints, scene } from "./palette";

const MAX = 240;
const WHEEL_R = 0.34;

function profile(points: [number, number][], width: number, bevel: number) {
  const shape = new THREE.Shape(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  g.translate(0, 0, -width / 2);
  return g;
}

function boxes(list: [number, number, number, number, number, number][]) {
  // [x, y, z, length, height, width] in car space: +x forward, +y up, +z right.
  return mergeGeometries(
    list.map(([x, y, z, l, h, w]) =>
      new THREE.BoxGeometry(l, h, w).translate(x, y, z).toNonIndexed(),
    ),
  );
}

// A small hatchback, 4.4 m long, matching LENGTH in traffic.ts.
function bodyGeometry() {
  const lower = profile(
    [
      [-2.18, 0.3],
      [2.14, 0.3],
      [2.22, 0.48],
      [2.18, 0.76],
      [1.15, 0.9],
      [-1.95, 0.93],
      [-2.2, 0.86],
      [-2.22, 0.52],
    ],
    1.62,
    0.07,
  );
  const roof = new THREE.BoxGeometry(1.2, 0.06, 1.42)
    .translate(-0.33, 1.4, 0)
    .toNonIndexed();
  return mergeGeometries([lower.toNonIndexed(), roof]);
}
function glassGeometry() {
  return profile(
    [
      [1.12, 0.88],
      [0.28, 1.38],
      [-0.95, 1.39],
      [-1.78, 0.9],
    ],
    1.48,
    0.04,
  );
}

type Smooth = {
  pitch: number;
  wheel: number;
  steer: number;
  settle: number;
  mode: Car["mode"];
};

export class Cars {
  readonly group = new THREE.Group();
  private body: THREE.InstancedMesh;
  private glass: THREE.InstancedMesh;
  private wheels: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private tail: THREE.InstancedMesh;
  private reverse: THREE.InstancedMesh;
  private left: THREE.InstancedMesh;
  private right: THREE.InstancedMesh;
  private blob: THREE.InstancedMesh;
  private halo: THREE.InstancedMesh;
  private state = new Map<number, Smooth>();
  private m = new THREE.Matrix4();
  private part = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, "YZX");
  private v = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  private col = new THREE.Color();
  /** cars drawn this frame, in instance order, for picking */
  drawn: { id: number; x: number; z: number }[] = [];
  ghost = 1; // 1 = solid, lower = see-through (radio lens)

  constructor(private reduced: boolean) {
    const lit = (count: number) =>
      new THREE.InstancedMesh(
        new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true }),
        count,
      );
    this.body = new THREE.InstancedMesh(
      bodyGeometry(),
      new THREE.MeshStandardMaterial({
        roughness: 0.38,
        metalness: 0.35,
        transparent: true,
      }),
      MAX,
    );
    this.glass = new THREE.InstancedMesh(
      glassGeometry(),
      new THREE.MeshStandardMaterial({
        color: scene.glass,
        roughness: 0.12,
        metalness: 0.6,
        transparent: true,
      }),
      MAX,
    );
    this.wheels = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.24, 14).rotateX(
        Math.PI / 2,
      ),
      new THREE.MeshStandardMaterial({
        color: scene.tyre,
        roughness: 0.9,
        transparent: true,
      }),
      MAX * 4,
    );
    this.head = lit(MAX);
    this.head.geometry = boxes([
      [2.2, 0.64, -0.58, 0.06, 0.13, 0.34],
      [2.2, 0.64, 0.58, 0.06, 0.13, 0.34],
    ]);
    this.tail = lit(MAX);
    this.tail.geometry = boxes([
      [-2.23, 0.72, -0.6, 0.06, 0.14, 0.36],
      [-2.23, 0.72, 0.6, 0.06, 0.14, 0.36],
    ]);
    this.reverse = lit(MAX);
    this.reverse.geometry = boxes([
      [-2.24, 0.56, -0.36, 0.05, 0.08, 0.14],
      [-2.24, 0.56, 0.36, 0.05, 0.08, 0.14],
    ]);
    this.left = lit(MAX);
    this.left.geometry = boxes([
      [2.16, 0.6, -0.84, 0.12, 0.08, 0.06],
      [-2.18, 0.72, -0.86, 0.12, 0.08, 0.06],
    ]);
    this.right = lit(MAX);
    this.right.geometry = boxes([
      [2.16, 0.6, 0.84, 0.12, 0.08, 0.06],
      [-2.18, 0.72, 0.86, 0.12, 0.08, 0.06],
    ]);
    // Soft contact shadow: grounds the car even where the sun's shadow is faint.
    this.blob = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(5, 2.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: blobTexture(),
        transparent: true,
        depthWrite: false,
        color: 0x000000,
      }),
      MAX,
    );
    // Amber ring under a driver who is circling: the cost of a wrong sign.
    this.halo = new THREE.InstancedMesh(
      new THREE.RingGeometry(2.7, 3.0, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: C.amber,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        toneMapped: false,
      }),
      MAX,
    );
    for (const mesh of [this.body, this.glass, this.wheels]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    this.blob.renderOrder = 1;
    for (const mesh of [
      this.blob,
      this.halo,
      this.body,
      this.glass,
      this.wheels,
      this.head,
      this.tail,
      this.reverse,
      this.left,
      this.right,
    ]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      this.group.add(mesh);
    }
    // Give the lit parts an instance colour buffer up front.
    for (const mesh of [
      this.body,
      this.head,
      this.tail,
      this.reverse,
      this.left,
      this.right,
    ])
      mesh.setColorAt(0, new THREE.Color());
  }

  /**
   * alpha: 0..1 between the previous and the current simulation step.
   * dt: real seconds since the last frame. night: 0 (day) to 1 (night).
   */
  update(cars: Car[], alpha: number, dt: number, now: number, night: number) {
    let n = 0;
    this.drawn = [];
    const blinkOn = Math.floor(now * 2.8) % 2 === 0;
    const seen = new Set<number>();
    for (const car of cars) {
      if (car.mode === "loop" || car.mode === "queued" || n >= MAX) continue;
      seen.add(car.id);
      const st = this.state.get(car.id) ?? {
        pitch: 0,
        wheel: 0,
        steer: 0,
        settle: -1,
        mode: car.mode,
      };
      this.state.set(car.id, st);
      if (st.mode !== "parked" && car.mode === "parked" && !this.reduced)
        st.settle = 0;
      st.mode = car.mode;

      const x = car.px + (car.x - car.px) * alpha;
      const z = car.pz + (car.z - car.pz) * alpha;
      let dh = car.heading - car.ph;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const h = car.ph + dh * alpha;
      const backwards = car.mode === "reverse";
      // Body pitch follows acceleration (nose dips when braking), eased so it
      // reads as weight transfer rather than a twitch.
      const k = 1 - Math.exp(-dt * 7);
      const target =
        car.mode === "parked"
          ? 0
          : THREE.MathUtils.clamp(
              (backwards ? 1 : -1) * car.accel * 0.011,
              -0.035,
              0.035,
            );
      st.pitch += (target - st.pitch) * k;
      st.wheel += ((backwards ? -1 : 1) * car.v * dt) / WHEEL_R;
      // Front wheels steer with the turn rate (the parking swing shows clearly).
      const yawRate = car.v > 0.05 ? dh / 0.1 : 0;
      st.steer +=
        (THREE.MathUtils.clamp(
          (backwards ? -1 : 1) * yawRate * 0.9,
          -0.55,
          0.55,
        ) -
          st.steer) *
        k;
      // Settle: a damped bob as the suspension takes the stop.
      let bob = 0;
      if (st.settle >= 0) {
        st.settle += dt;
        bob = -0.05 * Math.exp(-st.settle * 6) * Math.sin(st.settle * 16);
        if (st.settle > 1.2) st.settle = -1;
      }

      this.q.setFromEuler(this.e.set(0, -h, st.pitch));
      this.m.compose(this.v.set(x, bob, z), this.q, this.s.set(1, 1, 1));
      this.body.setMatrixAt(n, this.m);
      this.glass.setMatrixAt(n, this.m);
      this.head.setMatrixAt(n, this.m);
      this.tail.setMatrixAt(n, this.m);
      this.reverse.setMatrixAt(n, this.m);
      this.left.setMatrixAt(n, this.m);
      this.right.setMatrixAt(n, this.m);
      this.blob.setMatrixAt(
        n,
        this.part.compose(
          this.v.set(x, 0.02, z),
          this.q.setFromEuler(this.e.set(0, -h, 0)),
          this.s,
        ),
      );
      const circling = car.searches > 0 && car.parkedAt === null;
      this.halo.setMatrixAt(
        n,
        circling ? this.part.makeTranslation(x, 0.03, z) : this.hidden,
      );

      // Wheels: spin with distance; the front pair also steers.
      const carM = this.m.clone();
      let w = 0;
      for (const [wx, wz, front] of [
        [1.36, -0.78, 1],
        [1.36, 0.78, 1],
        [-1.38, -0.78, 0],
        [-1.38, 0.78, 0],
      ] as const) {
        this.e.set(0, front ? -st.steer : 0, -st.wheel);
        this.part.compose(
          this.v.set(wx, WHEEL_R, wz),
          this.q.setFromEuler(this.e),
          this.s.set(1, 1, 1),
        );
        this.wheels.setMatrixAt(n * 4 + w++, carM.clone().multiply(this.part));
      }

      this.body.setColorAt(n, paints[car.paint % paints.length]);
      // Lights: colour is brightness (MeshBasic, not tone mapped).
      const braking =
        (car.mode === "drive" || car.mode === "reverse") &&
        (car.accel < -0.4 || car.v < 0.3);
      const parked = car.mode === "parked";
      this.head.setColorAt(
        n,
        this.col
          .set(C.cyan)
          .lerp(new THREE.Color("#ffffff"), 0.7)
          .multiplyScalar(parked ? 0.08 : 0.35 + 0.9 * night),
      );
      this.tail.setColorAt(
        n,
        this.col
          .set(C.red)
          .multiplyScalar(parked ? 0.12 : braking ? 1.3 : 0.35 + 0.3 * night),
      );
      this.reverse.setColorAt(
        n,
        this.col.set("#ffffff").multiplyScalar(backwards ? 1.1 : 0.06),
      );
      const amber = (on: boolean) =>
        this.col.set(C.amber).multiplyScalar(on ? 1.4 : 0.12);
      this.left.setColorAt(n, amber(car.blinker === -1 && blinkOn));
      this.right.setColorAt(n, amber(car.blinker === 1 && blinkOn));
      this.drawn.push({ id: car.id, x, z });
      n++;
    }
    for (const id of this.state.keys())
      if (!seen.has(id)) this.state.delete(id);
    for (const mesh of [
      this.body,
      this.glass,
      this.head,
      this.tail,
      this.reverse,
      this.left,
      this.right,
      this.blob,
      this.halo,
    ]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.wheels.count = n * 4;
    this.wheels.instanceMatrix.needsUpdate = true;
    // The halo breathes slowly so a circling car is easy to spot in a crowd.
    (this.halo.material as THREE.MeshBasicMaterial).opacity = this.reduced
      ? 0.7
      : 0.5 + 0.3 * Math.sin(now * 3.2);
    for (const mesh of [
      this.body,
      this.glass,
      this.wheels,
      this.head,
      this.tail,
      this.reverse,
      this.left,
      this.right,
    ]) {
      const mat = mesh.material as THREE.Material & { opacity: number };
      mat.opacity = this.ghost;
      mat.depthWrite = this.ghost > 0.9;
    }
    (this.blob.material as THREE.MeshBasicMaterial).opacity = 0.55 * this.ghost;
  }
}

function blobTexture() {
  // A radial fade on a square canvas; the 5 x 2.4 m plane stretches it into an ellipse.
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  grad.addColorStop(0, "rgba(0,0,0,0.85)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
