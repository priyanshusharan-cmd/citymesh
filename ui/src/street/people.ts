// People. Scenery only: nobody here is counted.
//
// Two kinds:
//   crossers  - walk round the corners of a signalled junction, crossing at the
//               zebras only in their walk phase, which is when the road they
//               cross has a red (sim/street/signals.ts) and leaves time to
//               finish. Through cars also stop for anyone in their path.
//   strollers - walk up and down every pavement, now and then stopping to look
//               at a shop; they turn back at the end of a block and never step
//               onto the road.
//
// Each figure has legs and arms that swing as it walks, a torso, a head and
// hair; some wear a kurta or saree. All of it is instanced: one draw call per
// body part for everyone.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { noise } from "../../sim/core";
import { STREET_Z } from "../../sim/street/mesh";
import { walk } from "../../sim/street/signals";
import {
  CROSS,
  CROSS_HALF,
  KERB,
  RING,
  RING_HALF,
  ringHalf,
  SIDE,
  pieces,
  signalled,
  type Junction,
} from "./roads";

const MAX = 320;
const AREA = 150; // people stroll within this distance of the centre
const pick = <T>(list: T[], k: number) =>
  list[Math.floor(k * list.length) % list.length];
const hex = (list: string[]) => list.map((c) => new THREE.Color(c));
const SHIRTS = hex([
  "#c8473d",
  "#2f6fa8",
  "#e0a43a",
  "#3f8a55",
  "#f1efe8",
  "#7b4f9e",
  "#1f2226",
  "#d9719a",
  "#4aa3a8",
  "#e8e2d0",
  "#94a3b8",
]);
const TROUSERS = hex(["#2b3a55", "#1f2226", "#6b5b45", "#4a4f55", "#a89f8c"]);
const GARMENTS = hex([
  "#c0395a",
  "#e0a43a",
  "#2f8a7a",
  "#7b4f9e",
  "#d96f3a",
  "#3a6fb5",
]); // kurta, saree
const SKIN = hex(["#8d5a3b", "#6b4329", "#a8714a", "#c08a5e", "#7a4c30"]);
const HAIR = hex(["#141110", "#2a1d16", "#3b2a20", "#8a8580"]);

type Look = {
  shirt: THREE.Color;
  legs: THREE.Color;
  skin: THREE.Color;
  hair: THREE.Color;
  robe: THREE.Color | null;
  sleeves: boolean;
  scale: number;
};
type Crosser = {
  kind: "cross";
  j: Junction;
  corner: number; // 0..3, the corner they stand at or walk from
  turn: 1 | -1; // which way round the junction
  crossing: boolean;
  t: number; // progress across, 0..1
  until: number; // earliest sim time to leave the corner
};
type Stroller = {
  kind: "stroll";
  axis: "x" | "z"; // the axis the pavement runs along
  at: number; // the pavement line on the other axis
  a: number; // the block's ends along the pavement
  b: number;
  dir: 1 | -1;
  pause: number; // seconds left standing still
};
type Person = (Crosser | Stroller) & {
  look: Look;
  speed: number;
  x: number;
  z: number;
  heading: number;
  step: number; // walk cycle
  moving: boolean;
};

// Crossing corners in walking order: (-,-), (-,+), (+,+), (+,-).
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
  private legs: THREE.InstancedMesh;
  private arms: THREE.InstancedMesh;
  private torso: THREE.InstancedMesh;
  private robe: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private hair: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private part = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  private zAxis = new THREE.Vector3(0, 0, 1);
  private yAxis = new THREE.Vector3(0, 1, 0);

  constructor() {
    let k = 0;
    const look = (): Look => {
      const robe = noise(70, k) < 0.3 ? pick(GARMENTS, noise(71, k)) : null;
      return {
        shirt: robe ?? pick(SHIRTS, noise(72, k)),
        legs: pick(TROUSERS, noise(73, k)),
        skin: pick(SKIN, noise(74, k)),
        hair: pick(HAIR, noise(75, k)),
        robe,
        sleeves: noise(76, k) > 0.45,
        scale: 0.92 + 0.14 * noise(77, k),
      };
    };
    const base = () => ({
      look: look(),
      speed: 1.2 + 0.45 * noise(78, k),
      x: 0,
      z: 0,
      heading: 0,
      step: noise(79, k) * 6,
      moving: false,
    });

    // Crossers at the junctions nearest the parking streets.
    for (const j of signalled.filter(
      (j) => Math.abs(j.x) <= 120 && Math.abs(j.z) <= 72,
    ))
      for (let c = 0; c < 3; c++, k++) {
        const corner = Math.floor(noise(51, k) * 4);
        const [x, z] = cornerAt(j, corner);
        this.list.push({
          ...base(),
          kind: "cross",
          j,
          corner,
          turn: noise(52, k) > 0.5 ? 1 : -1,
          crossing: false,
          t: 0,
          until: noise(54, k) * 20,
          x,
          z,
        });
      }

    // Strollers on every pavement within the area, roughly one per 16 m.
    const lines: { axis: "x" | "z"; at: number; gaps: [number, number][] }[] =
      [];
    const crossGaps = CROSS.map(
      (x) => [x, CROSS_HALF + SIDE + 1] as [number, number],
    );
    for (const z0 of STREET_Z) {
      lines.push({ axis: "x", at: z0 - (KERB + 2.2), gaps: crossGaps }); // north: clear of the street trees
      lines.push({ axis: "x", at: z0 + (KERB + 1.9), gaps: crossGaps }); // south: clear of the lamps
    }
    for (const z0 of RING)
      for (const s of [-1, 1])
        lines.push({
          axis: "x",
          at: z0 + s * (ringHalf(z0) + 1.2),
          gaps: crossGaps,
        });
    const ewGaps = [
      ...STREET_Z.map((z) => [z, KERB + 3.5] as [number, number]),
      ...RING.map((z) => [z, ringHalf(z) + SIDE + 1] as [number, number]),
    ];
    for (const x0 of CROSS)
      for (const s of [-1, 1])
        lines.push({
          axis: "z",
          at: x0 + s * (CROSS_HALF + 1.2),
          gaps: ewGaps,
        });
    for (const line of lines) {
      if (Math.abs(line.at) > AREA) continue;
      for (const [a, b] of pieces(-AREA, AREA, line.gaps)) {
        if (b - a < 6) continue;
        for (
          let s = a + 3;
          s < b - 3 && this.list.length < MAX;
          s += 10 + noise(80, k) * 12, k++
        ) {
          const along = s;
          const at = line.at + (noise(81, k) - 0.5) * 0.8;
          this.list.push({
            ...base(),
            kind: "stroll",
            axis: line.axis,
            at,
            a: a + 1,
            b: b - 1,
            dir: noise(82, k) > 0.5 ? 1 : -1,
            pause: noise(83, k) < 0.2 ? noise(84, k) * 6 : 0,
            x: line.axis === "x" ? along : at,
            z: line.axis === "x" ? at : along,
          });
        }
      }
    }

    const mat = () => new THREE.MeshStandardMaterial({ roughness: 0.85 });
    const make = (g: THREE.BufferGeometry, count: number) => {
      const im = new THREE.InstancedMesh(g, mat(), count);
      im.castShadow = true;
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(im);
      return im;
    };
    // Limbs hang from their joint, so a rotation swings them.
    this.legs = make(
      new THREE.CylinderGeometry(0.075, 0.06, 0.84, 8).translate(0, -0.42, 0),
      MAX * 2,
    );
    this.arms = make(
      new THREE.CylinderGeometry(0.052, 0.045, 0.62, 7).translate(0, -0.31, 0),
      MAX * 2,
    );
    this.torso = make(
      new THREE.CylinderGeometry(0.18, 0.15, 0.6, 10)
        .scale(1, 1, 0.72)
        .translate(0, 1.16, 0),
      MAX,
    );
    this.robe = make(
      new THREE.CylinderGeometry(0.17, 0.27, 0.82, 10)
        .scale(1, 1, 0.8)
        .translate(0, 0.45, 0),
      MAX,
    );
    this.head = make(
      new THREE.SphereGeometry(0.11, 12, 10)
        .scale(0.92, 1.05, 0.9)
        .translate(0, 1.6, 0),
      MAX,
    );
    this.hair = make(
      new THREE.SphereGeometry(
        0.118,
        12,
        8,
        0,
        Math.PI * 2,
        0,
        Math.PI / 2,
      ).translate(0, 1.615, 0),
      MAX,
    );

    this.list.forEach((p, i) => {
      const L = p.look;
      this.torso.setColorAt(i, L.shirt);
      this.robe.setColorAt(i, L.robe ?? L.legs);
      this.head.setColorAt(i, L.skin);
      this.hair.setColorAt(i, L.hair);
      for (const side of [0, 1]) {
        this.legs.setColorAt(i * 2 + side, L.robe ? L.skin : L.legs);
        this.arms.setColorAt(i * 2 + side, L.sleeves ? L.shirt : L.skin);
      }
    });
    this.makePets();
  }

  // ---------- cats and dogs ----------
  // Dogs: about one stroller in eight walks one on a lead; a few street dogs
  // doze on the pavement. Cats pad along the building side of the pavement,
  // stopping often. Scenery only, like everyone here.
  private pets: {
    species: "dog" | "cat";
    owner: number; // index in this.list, or -1
    x: number;
    z: number;
    heading: number;
    step: number;
    lying: boolean;
    track?: {
      axis: "x" | "z";
      at: number;
      a: number;
      b: number;
      dir: 1 | -1;
      pause: number;
    };
  }[] = [];
  private dogMesh!: THREE.InstancedMesh;
  private catMesh!: THREE.InstancedMesh;
  private leads!: THREE.LineSegments;

  private makePets() {
    const strollers = this.list
      .map((p, i) => ({ p, i }))
      .filter((e) => e.p.kind === "stroll") as {
      p: Person & Stroller;
      i: number;
    }[];
    strollers.forEach(({ p, i }, k) => {
      if (k % 8 === 3)
        this.pets.push({
          species: "dog",
          owner: i,
          x: p.x,
          z: p.z,
          heading: 0,
          step: 0,
          lying: false,
        });
      else if (k % 17 === 5)
        this.pets.push({
          species: "dog",
          owner: -1,
          x: p.x + 0.8,
          z: p.z + 0.5,
          heading: noise(110, k) * 6.28,
          step: 0,
          lying: true,
        });
      else if (k % 9 === 7)
        this.pets.push({
          species: "cat",
          owner: -1,
          x: p.x,
          z: p.z,
          heading: 0,
          step: 0,
          lying: false,
          track: {
            axis: p.axis,
            at: p.at + (noise(111, k) > 0.5 ? 0.7 : -0.7),
            a: p.a,
            b: p.b,
            dir: p.dir,
            pause: noise(112, k) * 8,
          },
        });
    });
    const part = (g: THREE.BufferGeometry) => g.toNonIndexed();
    const leg = (x: number, z: number, h: number, w: number) =>
      part(new THREE.BoxGeometry(w, h, w).translate(x, h / 2, z));
    const dog = mergeGeometries([
      part(new THREE.BoxGeometry(0.62, 0.26, 0.25).translate(0, 0.46, 0)),
      part(new THREE.BoxGeometry(0.25, 0.23, 0.21).translate(0.38, 0.62, 0)),
      part(new THREE.BoxGeometry(0.14, 0.1, 0.13).translate(0.55, 0.57, 0)),
      part(
        new THREE.BoxGeometry(0.06, 0.12, 0.06).translate(0.33, 0.78, -0.08),
      ),
      part(new THREE.BoxGeometry(0.06, 0.12, 0.06).translate(0.33, 0.78, 0.08)),
      part(
        new THREE.BoxGeometry(0.28, 0.06, 0.06)
          .rotateZ(0.7)
          .translate(-0.4, 0.62, 0),
      ),
      leg(0.22, -0.08, 0.34, 0.08),
      leg(0.22, 0.08, 0.34, 0.08),
      leg(-0.22, -0.08, 0.34, 0.08),
      leg(-0.22, 0.08, 0.34, 0.08),
    ]);
    const cat = mergeGeometries([
      part(new THREE.BoxGeometry(0.42, 0.17, 0.15).translate(0, 0.27, 0)),
      part(new THREE.SphereGeometry(0.1, 8, 6).translate(0.26, 0.38, 0)),
      part(new THREE.ConeGeometry(0.035, 0.08, 4).translate(0.25, 0.49, -0.05)),
      part(new THREE.ConeGeometry(0.035, 0.08, 4).translate(0.25, 0.49, 0.05)),
      part(
        new THREE.CylinderGeometry(0.022, 0.03, 0.36, 5)
          .rotateZ(0.5)
          .translate(-0.29, 0.42, 0),
      ),
      leg(0.14, -0.05, 0.2, 0.05),
      leg(0.14, 0.05, 0.2, 0.05),
      leg(-0.14, -0.05, 0.2, 0.05),
      leg(-0.14, 0.05, 0.2, 0.05),
    ]);
    const coats = (list: string[]) => list.map((c) => new THREE.Color(c));
    const DOGS = coats(["#8a5a35", "#c9a26b", "#1f1d1b", "#e8e2d6", "#6b4a2f"]);
    const CATS = coats(["#d98a3a", "#7f8287", "#1d1c1b", "#efe9df", "#a0805a"]);
    const nDog = this.pets.filter((p) => p.species === "dog").length;
    const nCat = this.pets.length - nDog;
    const mesh = (g: THREE.BufferGeometry, n: number) => {
      const im = new THREE.InstancedMesh(
        g,
        new THREE.MeshStandardMaterial({ roughness: 0.9 }),
        Math.max(1, n),
      );
      im.castShadow = true;
      im.frustumCulled = false;
      this.group.add(im);
      return im;
    };
    this.dogMesh = mesh(dog, nDog);
    this.catMesh = mesh(cat, nCat);
    let di = 0,
      ci = 0;
    this.pets.forEach((p, k) => {
      if (p.species === "dog")
        this.dogMesh.setColorAt(di++, DOGS[k % DOGS.length]);
      else this.catMesh.setColorAt(ci++, CATS[k % CATS.length]);
    });
    const leadGeo = new THREE.BufferGeometry();
    leadGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(nDog * 6), 3),
    );
    this.leads = new THREE.LineSegments(
      leadGeo,
      new THREE.LineBasicMaterial({ color: "#2a2a2a" }),
    );
    this.leads.frustumCulled = false;
    this.group.add(this.leads);
  }

  private updatePets(dt: number, reduced: boolean) {
    const lead = this.leads.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    let di = 0,
      ci = 0;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (const p of this.pets) {
      let moving = false;
      if (p.owner >= 0) {
        // Trot at the owner's side, a little ahead, on a loose lead.
        const o = this.list[p.owner];
        const hx = Math.cos(o.heading),
          hz = Math.sin(o.heading);
        const tx = o.x + hx * 0.6 - hz * 0.75,
          tz = o.z + hz * 0.6 + hx * 0.75;
        const k = Math.min(1, dt * 5);
        p.x += (tx - p.x) * k;
        p.z += (tz - p.z) * k;
        p.heading = o.heading;
        moving = o.moving;
        lead.setXYZ(di * 2, o.x - hz * 0.3, 0.9, o.z + hx * 0.3);
        lead.setXYZ(di * 2 + 1, p.x + hx * 0.3, 0.6, p.z + hz * 0.3);
      } else if (p.track && dt > 0) {
        const tr = p.track;
        if (tr.pause > 0) tr.pause -= dt;
        else {
          let s = (tr.axis === "x" ? p.x : p.z) + tr.dir * 0.55 * dt;
          if (s > tr.b || s < tr.a) {
            s = Math.min(tr.b, Math.max(tr.a, s));
            tr.dir = tr.dir === 1 ? -1 : 1;
          } else if (noise(113, Math.floor(s * 3)) < 0.01)
            tr.pause = 3 + noise(114, Math.floor(s)) * 9;
          if (tr.axis === "x") {
            p.x = s;
            p.z = tr.at;
          } else {
            p.z = s;
            p.x = tr.at;
          }
          p.heading =
            tr.axis === "x"
              ? tr.dir === 1
                ? 0
                : Math.PI
              : tr.dir === 1
                ? Math.PI / 2
                : -Math.PI / 2;
          moving = true;
        }
      }
      if (moving && !reduced) p.step += dt * 14;
      const bob = moving && !reduced ? Math.abs(Math.sin(p.step)) * 0.04 : 0;
      q.setFromAxisAngle(up, -p.heading);
      m.compose(
        new THREE.Vector3(p.x, bob, p.z),
        q,
        new THREE.Vector3(1, p.lying ? 0.55 : 1, p.lying ? 1.25 : 1),
      );
      if (p.species === "dog") {
        if (p.owner < 0) {
          lead.setXYZ(di * 2, 0, -50, 0);
          lead.setXYZ(di * 2 + 1, 0, -50, 0);
        }
        this.dogMesh.setMatrixAt(di++, m);
      } else this.catMesh.setMatrixAt(ci++, m);
    }
    this.dogMesh.count = di;
    this.catMesh.count = ci;
    this.dogMesh.instanceMatrix.needsUpdate = true;
    this.catMesh.instanceMatrix.needsUpdate = true;
    lead.needsUpdate = true;
  }

  /** dt: simulated seconds since the last frame (0 when paused); t: the sim clock. */
  update(dt: number, t: number, reduced: boolean) {
    this.walkers.length = 0;
    this.list.forEach((p, i) => {
      p.moving = false;
      if (p.kind === "cross") this.cross(p, i, dt, t);
      else this.stroll(p, i, dt);
      if (p.moving) p.step += dt * p.speed * 3.8;
      this.draw(p, i, reduced);
    });
    this.updatePets(dt, reduced);
    for (const im of [this.legs, this.arms]) im.count = this.list.length * 2;
    for (const im of [this.torso, this.robe, this.head, this.hair])
      im.count = this.list.length;
    for (const im of [
      this.legs,
      this.arms,
      this.torso,
      this.robe,
      this.head,
      this.hair,
    ]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }

  private cross(p: Person & Crosser, i: number, dt: number, t: number) {
    const next = (p.corner + p.turn + 4) % 4;
    // Legs 0-1 and 2-3 cross the east-west road; 1-2 and 3-0 the cross road.
    const lo = Math.min(p.corner, next),
      hi = Math.max(p.corner, next);
    const across =
      (lo === 0 && hi === 3) || (lo === 1 && hi === 2) ? "ns" : "ew";
    const [ax, az] = cornerAt(p.j, p.corner);
    const [bx, bz] = cornerAt(p.j, next);
    if (!p.crossing && dt > 0 && t >= p.until && walk(across, p.j.x, t)) {
      p.crossing = true;
      p.t = 0;
    }
    if (!p.crossing) return;
    const len = Math.hypot(bx - ax, bz - az);
    p.t += (p.speed * 1.15 * dt) / len; // people hurry a little on a crossing
    p.x = ax + (bx - ax) * Math.min(1, p.t);
    p.z = az + (bz - az) * Math.min(1, p.t);
    p.heading = Math.atan2(bz - az, bx - ax);
    p.moving = dt > 0;
    this.walkers.push({ x: p.x, z: p.z });
    if (p.t >= 1) {
      p.crossing = false;
      p.corner = next;
      // Linger a little at the kerb before the next crossing.
      p.until = t + 2 + noise(60, i, Math.floor(t)) * 14;
      p.x = bx + (noise(61, i, Math.floor(t)) - 0.5) * 1.2;
      p.z = bz + (noise(62, i, Math.floor(t)) - 0.5) * 1.2;
    }
  }

  private stroll(p: Person & Stroller, i: number, dt: number) {
    if (dt <= 0) return;
    if (p.pause > 0) {
      p.pause -= dt;
      return;
    }
    let s = p.axis === "x" ? p.x : p.z;
    s += p.dir * p.speed * dt;
    if (s > p.b || s < p.a) {
      // End of the block: turn back after a moment.
      s = Math.min(p.b, Math.max(p.a, s));
      p.dir = p.dir === 1 ? -1 : 1;
      p.pause = 0.8 + noise(85, i, Math.floor(s)) * 2;
    } else if (noise(86, i, Math.floor(s / 7)) < 0.004 * p.speed * dt * 60) {
      p.pause = 2 + noise(87, i, Math.floor(s)) * 5; // stop to look at a shop
    }
    if (p.axis === "x") p.x = s;
    else p.z = s;
    p.heading =
      p.axis === "x"
        ? p.dir === 1
          ? 0
          : Math.PI
        : p.dir === 1
          ? Math.PI / 2
          : -Math.PI / 2;
    p.moving = true;
  }

  private draw(p: Person, i: number, reduced: boolean) {
    const L = p.look;
    const swing = p.moving && !reduced ? Math.sin(p.step) : 0;
    const bob = p.moving && !reduced ? Math.abs(Math.cos(p.step)) * 0.035 : 0;
    // Local frame: +x is the way the person faces.
    this.q.setFromAxisAngle(this.yAxis, -p.heading);
    this.m.compose(
      this.v.set(p.x, bob, p.z),
      this.q,
      this.one.clone().multiplyScalar(L.scale),
    );
    const body = this.m;
    this.torso.setMatrixAt(i, body);
    this.head.setMatrixAt(i, body);
    this.hair.setMatrixAt(i, body);
    this.robe.setMatrixAt(i, L.robe ? body : this.hidden);
    for (const side of [0, 1]) {
      const z = side ? 0.095 : -0.095;
      const a = (side ? 1 : -1) * swing * 0.5;
      const rot = new THREE.Quaternion().setFromAxisAngle(this.zAxis, a);
      this.legs.setMatrixAt(
        i * 2 + side,
        body
          .clone()
          .multiply(
            this.part.compose(
              this.v.set(0, 0.86, z),
              rot,
              this.one.set(1, 1, 1),
            ),
          ),
      );
      const armRot = new THREE.Quaternion().setFromAxisAngle(
        this.zAxis,
        -a * 0.75,
      );
      this.arms.setMatrixAt(
        i * 2 + side,
        body
          .clone()
          .multiply(
            this.part.compose(
              this.v.set(0, 1.42, side ? 0.21 : -0.21),
              armRot,
              this.one.set(1, 1, 1),
            ),
          ),
      );
    }
  }
}
