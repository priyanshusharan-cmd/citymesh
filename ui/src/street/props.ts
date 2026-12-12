// Street furniture: traffic lights that show the signal plan, street lamps
// with their night glow, road signs and bus shelters. Scenery only.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { STREET_Z, END_X } from "../../sim/street/mesh";
import { light, type Light } from "../../sim/street/signals";
import { POLE } from "./radio";
import { GATEWAYS } from "../../sim/street/mesh";
import {
  CROSS,
  CROSS_HALF,
  KERB,
  RB,
  REACH,
  RING,
  RING_HALF,
  ringHalf,
  BOULEVARD,
  SIDE,
  roundabouts,
  signalled,
} from "./roads";
import { scene as S } from "./palette";

const LAMP: Record<Light, THREE.Color> = {
  red: new THREE.Color("#ff3b30"),
  amber: new THREE.Color("#ffb000"),
  green: new THREE.Color("#2fd158"),
};
const OFF = new THREE.Color("#2b2d30");

type Head = { x: number; axis: "ew" | "ns" };

export class Props {
  readonly group = new THREE.Group();
  private heads: Head[] = [];
  private lamps: THREE.InstancedMesh; // 3 per head: red, amber, green
  private glow: THREE.Mesh;
  private lampHead: THREE.MeshBasicMaterial;

  constructor() {
    const poles: THREE.BufferGeometry[] = [];
    const boxes: THREE.BufferGeometry[] = [];
    const bulbs: THREE.Matrix4[] = [];
    const gateways = GATEWAYS.map((g) => POLE(g));

    // ---- traffic lights: one on the near-left corner of every approach ----
    // [traffic direction along x, along z], the corner it stands on, which way it faces.
    const approaches: {
      dx: number;
      dz: number;
      cx: number;
      cz: number;
      axis: "ew" | "ns";
    }[] = [
      { dx: 1, dz: 0, cx: -1, cz: -1, axis: "ew" }, // eastbound, keeps to the north side
      { dx: -1, dz: 0, cx: 1, cz: 1, axis: "ew" }, // westbound
      { dx: 0, dz: 1, cx: 1, cz: -1, axis: "ns" }, // southbound
      { dx: 0, dz: -1, cx: -1, cz: 1, axis: "ns" }, // northbound
    ];
    const m = new THREE.Matrix4();
    for (const j of signalled)
      for (const a of approaches) {
        const x = j.x + a.cx * (j.hx + 1.1);
        const z = j.z + a.cz * (j.hz + 1.1);
        // Facing the oncoming traffic: rotate the head so its front looks back along -d.
        const yaw = Math.atan2(a.dx, a.dz) + Math.PI;
        const nearGateway = gateways.some(
          (g) => Math.hypot(g.x - x, g.z - z) < 1.6,
        );
        if (!nearGateway)
          poles.push(
            new THREE.CylinderGeometry(0.08, 0.1, 3.9, 8)
              .translate(x, 1.95, z)
              .toNonIndexed(),
          );
        const q = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          yaw,
        );
        m.compose(new THREE.Vector3(x, 3.5, z), q, new THREE.Vector3(1, 1, 1));
        boxes.push(
          new THREE.BoxGeometry(0.42, 1.15, 0.3).applyMatrix4(m).toNonIndexed(),
        );
        for (let k = 0; k < 3; k++) {
          const b = new THREE.Matrix4().compose(
            new THREE.Vector3(0, 0.36 - k * 0.36, 0.17)
              .applyQuaternion(q)
              .add(new THREE.Vector3(x, 3.5, z)),
            q,
            new THREE.Vector3(1, 1, 1),
          );
          bulbs.push(b);
        }
        this.heads.push({ x: j.x, axis: a.axis });
      }

    // ---- street lamps: parking streets (south pavement) and ring roads ----
    const lampAt: [number, number, number][] = []; // x, z, arm direction (z)
    const clear = (x: number) =>
      CROSS.every((c) => Math.abs(x - c) > CROSS_HALF + SIDE + 4);
    for (const z0 of STREET_Z)
      for (let x = -REACH + 27; x <= REACH - 27; x += 22)
        if (clear(x)) lampAt.push([x, z0 + KERB + 0.5, -1]);
    for (const z0 of RING)
      for (let x = -REACH + 20; x <= REACH - 20; x += 26)
        if (!clear(x)) continue;
        else if (BOULEVARD.includes(z0))
          // Boulevard: double-armed lamps on the median, lighting both carriageways.
          lampAt.push([x, z0, -1], [x, z0, 1]);
        else lampAt.push([x, z0 + ringHalf(z0) + 0.4, -1]);
    const lampHeads: THREE.BufferGeometry[] = [];
    for (const [x, z, s] of lampAt) {
      poles.push(
        new THREE.CylinderGeometry(0.08, 0.11, 5, 6)
          .translate(x, 2.5, z)
          .toNonIndexed(),
        new THREE.BoxGeometry(0.1, 0.1, 1.4)
          .translate(x, 4.9, z + s * 0.6)
          .toNonIndexed(),
      );
      lampHeads.push(
        new THREE.BoxGeometry(0.5, 0.14, 0.32)
          .translate(x, 4.8, z + s * 1.2)
          .toNonIndexed(),
      );
    }

    // ---- signs: P at each kerb, speed limits, give way at roundabouts ----
    const signs: Record<"park" | "limit" | "yield", THREE.BufferGeometry[]> = {
      park: [],
      limit: [],
      yield: [],
    };
    const backs: THREE.BufferGeometry[] = [];
    const sign = (
      kind: keyof typeof signs,
      x: number,
      z: number,
      yaw: number,
    ) => {
      poles.push(
        new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6)
          .translate(x, 1.15, z)
          .toNonIndexed(),
      );
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yaw,
      );
      const at = new THREE.Matrix4().compose(
        new THREE.Vector3(x, 2.5, z),
        q,
        new THREE.Vector3(1, 1, 1),
      );
      signs[kind].push(
        new THREE.PlaneGeometry(0.85, 0.85)
          .translate(0, 0, 0.03)
          .applyMatrix4(at)
          .toNonIndexed(),
      );
      backs.push(
        new THREE.PlaneGeometry(0.85, 0.85)
          .rotateY(Math.PI)
          .applyMatrix4(at)
          .toNonIndexed(),
      );
    };
    for (const z0 of STREET_Z)
      for (const s of [-1, 1]) {
        // Facing traffic arriving at the start of each kerb.
        const x = s * (END_X + 1.5);
        sign(
          "park",
          x,
          z0 + s * (KERB + 0.4),
          s > 0 ? Math.PI / 2 : -Math.PI / 2,
        );
      }
    for (const x0 of CROSS)
      for (const z of [-48, 48, -95, 95]) {
        sign("limit", x0 + CROSS_HALF + 0.8, z, Math.PI); // facing southbound traffic
        sign("limit", x0 - CROSS_HALF - 0.8, z + 6, 0); // facing northbound traffic
      }
    for (const j of roundabouts)
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        // Left of each entry lane, facing the car about to enter.
        const lx = dz ? -dz * (CROSS_HALF + 0.9) : 0;
        const lz = dx ? dx * (ringHalf(j.z) + 0.9) : 0;
        sign(
          "yield",
          j.x + dx * (RB.out + 3) + lx,
          j.z + dz * (RB.out + 3) + lz,
          Math.atan2(dx, dz),
        );
      }

    // ---- bus shelters on the inner ring roads ----
    const shelters: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    for (const z0 of [-72, 72])
      for (const x of [-30, 30]) {
        const z = z0 + Math.sign(z0) * (ringHalf(z0) + SIDE - 0.7);
        shelters.push(
          new THREE.BoxGeometry(4.2, 0.12, 1.6)
            .translate(x, 2.6, z)
            .toNonIndexed(),
          new THREE.BoxGeometry(0.08, 2.6, 0.08)
            .translate(x - 2, 1.3, z + Math.sign(z0) * 0.7)
            .toNonIndexed(),
          new THREE.BoxGeometry(0.08, 2.6, 0.08)
            .translate(x + 2, 1.3, z + Math.sign(z0) * 0.7)
            .toNonIndexed(),
          new THREE.BoxGeometry(3, 0.1, 0.45)
            .translate(x, 0.5, z + Math.sign(z0) * 0.45)
            .toNonIndexed(),
        );
        glass.push(
          new THREE.BoxGeometry(4, 2.2, 0.05)
            .translate(x, 1.4, z + Math.sign(z0) * 0.75)
            .toNonIndexed(),
        );
      }

    const add = (
      geos: THREE.BufferGeometry[],
      mat: THREE.Material,
      cast = true,
    ) => {
      if (!geos.length) return;
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    add(
      poles,
      new THREE.MeshStandardMaterial({
        color: S.pole,
        roughness: 0.5,
        metalness: 0.4,
      }),
    );
    add(
      boxes,
      new THREE.MeshStandardMaterial({ color: "#26292d", roughness: 0.6 }),
    );
    add(
      shelters,
      new THREE.MeshStandardMaterial({
        color: "#3d6b8f",
        roughness: 0.5,
        metalness: 0.3,
      }),
    );
    add(
      glass,
      new THREE.MeshStandardMaterial({
        color: "#bcd6e4",
        transparent: true,
        opacity: 0.35,
        roughness: 0.1,
      }),
      false,
    );
    add(
      backs,
      new THREE.MeshStandardMaterial({ color: "#9aa0a6", roughness: 0.6 }),
      false,
    );
    for (const kind of Object.keys(signs) as (keyof typeof signs)[])
      add(
        signs[kind],
        new THREE.MeshStandardMaterial({
          map: signTexture(kind),
          roughness: 0.6,
        }),
        false,
      );
    this.lampHead = new THREE.MeshBasicMaterial({ color: "#9a9a94" });
    add(lampHeads, this.lampHead, false);

    this.lamps = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.15, 16),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      bulbs.length,
    );
    bulbs.forEach((b, i) => {
      this.lamps.setMatrixAt(i, b);
      this.lamps.setColorAt(i, OFF);
    });
    this.group.add(this.lamps);

    // Light pools under every lamp at night: one merged, additive mesh.
    this.glow = new THREE.Mesh(
      mergeGeometries(
        lampAt.map(([x, z, s]) =>
          new THREE.CircleGeometry(6, 28)
            .rotateX(-Math.PI / 2)
            .translate(x, 0.04, z + s * 2.6)
            .toNonIndexed(),
        ),
      ),
      new THREE.MeshBasicMaterial({
        map: glowTexture(),
        color: "#ffd9a0",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.group.add(this.glow);
  }

  /** t: the sim clock (the lights follow it); night: 0 by day, 1 at night. */
  update(t: number, night: number) {
    this.heads.forEach((h, i) => {
      const on = light(h.axis, h.x, t);
      (["red", "amber", "green"] as Light[]).forEach((c, k) =>
        this.lamps.setColorAt(i * 3 + k, c === on ? LAMP[c] : OFF),
      );
    });
    this.lamps.instanceColor!.needsUpdate = true;
    (this.glow.material as THREE.MeshBasicMaterial).opacity = 0.42 * night;
    this.lampHead.color.set("#9a9a94").lerp(new THREE.Color("#ffe2a8"), night);
  }
}

function signTexture(kind: "park" | "limit" | "yield") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#9aa0a6";
  g.fillRect(0, 0, 128, 128);
  if (kind === "park") {
    g.fillStyle = "#1f5fae";
    g.fillRect(6, 6, 116, 116);
    g.fillStyle = "#fff";
    g.font = "bold 96px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("P", 64, 70);
  } else if (kind === "limit") {
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(64, 64, 60, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 14;
    g.strokeStyle = "#d12f2f";
    g.beginPath();
    g.arc(64, 64, 52, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#111";
    g.font = "bold 52px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("30", 64, 68);
  } else {
    g.fillStyle = "#d12f2f";
    g.beginPath();
    g.moveTo(6, 10);
    g.lineTo(122, 10);
    g.lineTo(64, 120);
    g.closePath();
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.moveTo(30, 24);
    g.lineTo(98, 24);
    g.lineTo(64, 90);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.9)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
