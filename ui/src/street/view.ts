// The 3D street: three parallel shopping streets in the Commercial Street area,
// built once, then updated every frame from the live simulation.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { StreetWorld } from "../../sim/street/world";
import {
  BAY_DEPTH,
  BAY_LEN,
  END_X,
  GATEWAYS,
  PER_SIDE,
  ROAD_HALF,
  SENSORS,
  STREET_Z,
  bays,
} from "../../sim/street/mesh";
import { Ambient } from "./ambient";
import { Cars } from "./cars";
import { buildCity, type City } from "./city";
import { POLE, Radio, sitePos } from "./radio";
import { C, mix, scene as S } from "./palette";

export type Lens = "street" | "radio" | "signs";
export type Pick =
  { kind: "bay"; id: number } | { kind: "car"; id: number } | null;

const KERB = ROAD_HALF + BAY_DEPTH; // 6.4 m from the centre line to the kerb
const WALK = 3; // pavement width
const X0 = -86,
  X1 = 86; // drawn street length

// Night factor for an hour of the day: 0 in daylight, 1 at night.
export function nightOf(hour: number) {
  const s = (a: number, b: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  return 1 - s(5.5, 8, hour) + s(17.5, 20, hour);
}

function flat(w: number, d: number, x: number, y: number, z: number) {
  return new THREE.PlaneGeometry(w, d)
    .rotateX(-Math.PI / 2)
    .translate(x, y, z)
    .toNonIndexed();
}
function slab(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
) {
  return new THREE.BoxGeometry(w, h, d)
    .translate(x, y + h / 2, z)
    .toNonIndexed();
}

export class StreetView {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(34, 1, 1, 700);
  readonly controls: OrbitControls;
  private scene = new THREE.Scene();
  private hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  readonly cars: Cars;
  readonly radio: Radio;
  private city!: City;
  private ambient = new Ambient();
  private dim = 1; // eases towards 0.55 when a data lens is on, so the marks stand out
  private sensors: THREE.InstancedMesh;
  private tiles: THREE.InstancedMesh;
  private permits: THREE.InstancedMesh;
  private cones: THREE.InstancedMesh;
  private dug: THREE.InstancedMesh;
  private lampPools: THREE.Mesh[] = [];
  private hover: THREE.Mesh;
  private select: THREE.Mesh;
  private carRing: THREE.Mesh;
  private ray = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private m = new THREE.Matrix4();
  private col = new THREE.Color();
  private v = new THREE.Vector3();
  private size = { w: 1, h: 1 };
  private insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private dead = new Set<number>();
  private fly: {
    from: THREE.Vector3;
    to: THREE.Vector3;
    tFrom: THREE.Vector3;
    tTo: THREE.Vector3;
    start: number;
    dur: number;
  } | null = null;
  lens: Lens = "street";
  hovered: Pick = null;
  selected: Pick = null;
  ready = false;

  constructor(
    private host: HTMLElement,
    world: StreetWorld,
    private reduced: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    host.appendChild(this.renderer.domElement);

    this.scene.background = S.sky.clone();
    this.scene.fog = new THREE.Fog(S.sky.clone(), 170, 360);
    this.hemi.color = mix("#ffffff", "#b9d3e6", 0.6);
    this.hemi.groundColor = S.grassDark.clone();
    this.sun.position.set(-50, 95, 60);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -95;
    sc.right = 95;
    sc.top = 70;
    sc.bottom = -70;
    sc.far = 260;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.hemi, this.sun);

    this.buildStatic();

    // Bay sensors: small discs set into the parking lane.
    this.sensors = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.06, 18),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      SENSORS,
    );
    // What the sign believes, painted on each bay (signs lens).
    this.tiles = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(BAY_LEN - 0.5, BAY_DEPTH - 0.4).rotateX(
        -Math.PI / 2,
      ),
      new THREE.MeshBasicMaterial({
        toneMapped: false,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
      SENSORS,
    );
    for (const b of bays) {
      this.sensors.setMatrixAt(b.id, this.m.makeTranslation(b.x, 0.05, b.z));
      this.sensors.setColorAt(b.id, this.col.set(C.cyan));
      this.tiles.setMatrixAt(b.id, this.m.makeTranslation(b.x, 0.04, b.z));
      this.tiles.setColorAt(b.id, this.col.set(C.green));
    }
    this.tiles.renderOrder = 2;
    // Roadwork: an amber outline while only a permit is posted, then cones and a dug strip.
    this.permits = new THREE.InstancedMesh(
      frameGeometry(BAY_LEN - 0.3, BAY_DEPTH - 0.2, 0.14),
      new THREE.MeshBasicMaterial({ color: C.amber, toneMapped: false }),
      SENSORS,
    );
    this.cones = new THREE.InstancedMesh(
      mergeGeometries([
        new THREE.ConeGeometry(0.22, 0.7, 12)
          .translate(0, 0.4, 0)
          .toNonIndexed(),
        new THREE.BoxGeometry(0.46, 0.06, 0.46)
          .translate(0, 0.03, 0)
          .toNonIndexed(),
      ]),
      new THREE.MeshStandardMaterial({
        color: S.cone,
        roughness: 0.6,
        emissive: new THREE.Color(C.amber),
        emissiveIntensity: 0.25,
      }),
      SENSORS * 3,
    );
    this.cones.castShadow = true;
    this.dug = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(BAY_LEN - 0.2, BAY_DEPTH - 0.1).rotateX(
        -Math.PI / 2,
      ),
      new THREE.MeshStandardMaterial({ color: S.dug, roughness: 1 }),
      SENSORS,
    );
    for (const mesh of [this.permits, this.cones, this.dug]) mesh.count = 0;

    this.hover = new THREE.Mesh(
      frameGeometry(BAY_LEN, BAY_DEPTH, 0.1),
      new THREE.MeshBasicMaterial({
        color: C.cyan,
        transparent: true,
        opacity: 0.55,
        toneMapped: false,
      }),
    );
    this.select = new THREE.Mesh(
      frameGeometry(BAY_LEN + 0.3, BAY_DEPTH + 0.3, 0.2),
      new THREE.MeshBasicMaterial({ color: C.cyan, toneMapped: false }),
    );
    this.carRing = new THREE.Mesh(
      new THREE.RingGeometry(3, 3.3, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: C.cyan,
        toneMapped: false,
        transparent: true,
      }),
    );
    this.hover.visible = this.select.visible = this.carRing.visible = false;

    this.cars = new Cars(reduced);
    this.radio = new Radio(world, reduced);
    this.scene.add(
      this.sensors,
      this.tiles,
      this.permits,
      this.cones,
      this.dug,
      this.hover,
      this.select,
      this.carRing,
      this.cars.group,
      this.radio.group,
    );

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 22;
    this.controls.maxDistance = 230;
    this.controls.maxPolarAngle = 1.22;
    this.controls.screenSpacePanning = false;
    this.controls.addEventListener("change", () => {
      // Keep the target over the district so the street can't be lost off screen.
      const t = this.controls.target;
      t.x = THREE.MathUtils.clamp(t.x, -70, 70);
      t.z = THREE.MathUtils.clamp(t.z, -45, 45);
      t.y = 0;
    });
    this.home(false);
    if (!reduced) {
      // One-time arrival: the camera settles from a high overview onto the street.
      const to = this.camera.position.clone();
      this.camera.position.set(0, 210, 150);
      this.flyTo(to, this.controls.target.clone(), 1.6);
    }
    this.resize();
    this.ready = true;
  }

  home(animate = true) {
    const pos = new THREE.Vector3(0, 108, 96),
      target = new THREE.Vector3(0, 0, -2);
    if (animate) this.flyTo(pos, target, 1);
    else {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
    }
  }
  /** Bring one street into view: used by the incident so its kerb fills the frame. */
  focusStreet(street: number) {
    const z = STREET_Z[street];
    this.flyTo(
      new THREE.Vector3(0, 78, z + 52),
      new THREE.Vector3(0, 0, z + 3),
      1.2,
    );
  }
  focusBay(id: number) {
    const b = bays[id];
    const off = this.camera.position.clone().sub(this.controls.target);
    off.setLength(Math.min(off.length(), 70));
    const target = new THREE.Vector3(b.x, 0, b.z);
    this.flyTo(target.clone().add(off), target, 0.8);
  }
  private flyTo(to: THREE.Vector3, target: THREE.Vector3, dur: number) {
    if (this.reduced) {
      this.camera.position.copy(to);
      this.controls.target.copy(target);
      this.controls.update();
      return;
    }
    this.fly = {
      from: this.camera.position.clone(),
      to,
      tFrom: this.controls.target.clone(),
      tTo: target,
      start: performance.now() / 1000,
      dur,
    };
  }

  /** Panels cover parts of the canvas; centre the projection in what's left. */
  setInsets(i: { left: number; right: number; top: number; bottom: number }) {
    this.insets = i;
    this.resize();
  }
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const { left, right, top, bottom } = this.insets;
    this.camera.setViewOffset(
      w,
      h,
      (right - left) / 2,
      (bottom - top) / 2,
      w,
      h,
    );
    this.camera.updateProjectionMatrix();
  }

  /** Ground point under a screen position (client px relative to the canvas). */
  pick(x: number, y: number): Pick {
    this.ray.setFromCamera(
      new THREE.Vector2((x / this.size.w) * 2 - 1, -(y / this.size.h) * 2 + 1),
      this.camera,
    );
    const p = this.ray.ray.intersectPlane(this.ground, this.v);
    if (!p) return null;
    let best: Pick = null,
      d = 2.6;
    for (const c of this.cars.drawn) {
      if (c.id < 0) continue; // through traffic is scenery, not part of the model
      const dd = Math.hypot(c.x - p.x, c.z - p.z);
      if (dd < d) {
        d = dd;
        best = { kind: "car", id: c.id };
      }
    }
    if (best) return best;
    for (const b of bays)
      if (
        Math.abs(b.x - p.x) < BAY_LEN / 2 &&
        Math.abs(b.z - p.z) < BAY_DEPTH / 2 + 0.6
      )
        return { kind: "bay", id: b.id };
    return null;
  }

  /** Screen position of a world point, for HTML labels; null when behind the camera. */
  project(p: THREE.Vector3) {
    const v = this.v.copy(p).project(this.camera);
    if (v.z > 1) return null;
    return {
      x: (v.x * 0.5 + 0.5) * this.size.w,
      y: (-v.y * 0.5 + 0.5) * this.size.h,
    };
  }

  /** dt: real seconds since the last frame; simDt: simulated seconds (0 when paused). */
  frame(w: StreetWorld, alpha: number, dt: number, now: number, simDt = dt) {
    if (this.fly) {
      const k = Math.min(1, (now - this.fly.start) / this.fly.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // ease-in-out: on-screen movement
      this.camera.position.lerpVectors(this.fly.from, this.fly.to, e);
      this.controls.target.lerpVectors(this.fly.tFrom, this.fly.tTo, e);
      if (k >= 1) this.fly = null;
    }
    this.controls.update();

    // ---- light follows the clock ----
    const night = nightOf(w.hour);
    // Night shifts colour and turns lights on; the street must stay readable.
    // A data lens dims the world a little, so routes and signs carry the frame.
    const dimTo = this.lens === "street" ? 1 : 0.55;
    this.dim += (dimTo - this.dim) * (this.reduced ? 1 : 1 - Math.exp(-dt * 5));
    this.hemi.intensity = (1.5 - 1.05 * night) * this.dim;
    this.sun.intensity = (2.4 - 2.1 * night) * this.dim;
    this.sun.color
      .copy(mix("#ffffff", C.amber, 0.14))
      .lerp(mix(C.night, C.blue, 0.7), night);
    const sky = this.scene.background as THREE.Color;
    sky
      .copy(S.sky)
      .lerp(S.skyNight, night)
      .multiplyScalar(0.45 + 0.55 * this.dim);
    (this.scene.fog as THREE.Fog).color.copy(sky);
    this.city.setNight(night);
    for (const pool of this.lampPools)
      (pool.material as THREE.MeshBasicMaterial).opacity = 0.3 * night;

    // ---- sensors and what the sign shows ----
    const waiting = new Set(w.queued());
    for (const b of bays) {
      const id = b.id;
      let c: string = C.cyan;
      if (w.dead.has(id)) c = C.red;
      else if (w.permits.has(id) || waiting.has(id)) c = C.amber;
      else if (!w.routes[id]?.length) c = C.red;
      this.sensors.setColorAt(
        id,
        this.col.set(c).multiplyScalar(w.traffic.occupied[id] ? 0.5 : 1),
      );
      if (this.lens === "signs") {
        const shown = w.belief.shown(id, w.t);
        const taken = w.traffic.occupied[id];
        const tone =
          shown === "unknown"
            ? this.col.set(C.amber).multiplyScalar(0.8)
            : shown === "free"
              ? taken
                ? this.col.set(C.red)
                : this.col.set(C.green)
              : this.col.copy(mix(C.night, C.cyan, 0.22));
        this.tiles.setColorAt(id, tone);
      }
    }
    this.sensors.instanceColor!.needsUpdate = true;
    this.tiles.visible = this.lens === "signs";
    if (this.tiles.visible) this.tiles.instanceColor!.needsUpdate = true;

    // A sensor that dies bursts red once, so the loss is seen where it happens.
    for (const id of w.dead.keys())
      if (!this.dead.has(id) && id < SENSORS)
        this.radio.ping(id, C.red, now, true);
    this.dead = new Set(w.dead.keys());

    // ---- roadwork ----
    let np = 0,
      nc = 0,
      nd = 0;
    for (const b of bays) {
      const closed = w.traffic.closed.has(b.id);
      if (w.permits.has(b.id) && !closed)
        this.permits.setMatrixAt(np++, this.m.makeTranslation(b.x, 0.05, b.z));
      if (closed) {
        this.dug.setMatrixAt(nd++, this.m.makeTranslation(b.x, 0.035, b.z));
        for (const dx of [-1.8, 0, 1.8])
          this.cones.setMatrixAt(
            nc++,
            this.m.makeTranslation(b.x + dx, 0, b.z + (b.side ? -1 : 1) * 1.05),
          );
      }
    }
    this.permits.count = np;
    this.cones.count = nc;
    this.dug.count = nd;
    for (const mesh of [this.permits, this.cones, this.dug])
      mesh.instanceMatrix.needsUpdate = true;
    (this.permits.material as THREE.MeshBasicMaterial).color
      .set(C.amber)
      .multiplyScalar(this.reduced ? 1 : 0.7 + 0.3 * Math.sin(now * 4));

    // ---- lens: cars become see-through when the network or the signs are the subject ----
    const ghost = this.lens === "street" ? 1 : 0.28;
    const ease = this.reduced ? 1 : 1 - Math.exp(-dt * 6);
    this.cars.ghost += (ghost - this.cars.ghost) * ease;
    this.ambient.update(simDt, w.traffic.cars);
    this.cars.update(
      [...w.traffic.cars, ...this.ambient.cars],
      alpha,
      dt,
      now,
      night,
    );
    const sel = this.selected;
    this.radio.update(w, {
      now,
      dt,
      selected: sel?.kind === "bay" ? sel.id : null,
      lens: this.lens,
    });

    // ---- hover and selection ----
    const place = (mesh: THREE.Mesh, p: Pick) => {
      mesh.visible = p?.kind === "bay";
      if (p?.kind === "bay")
        mesh.position.set(bays[p.id].x, 0.07, bays[p.id].z);
    };
    place(
      this.hover,
      this.hovered?.kind === "bay" &&
        (sel?.kind !== "bay" || sel.id !== this.hovered.id)
        ? this.hovered
        : null,
    );
    place(this.select, sel);
    const car =
      sel?.kind === "car"
        ? this.cars.drawn.find((c) => c.id === sel.id)
        : undefined;
    this.carRing.visible = !!car;
    if (car) this.carRing.position.set(car.x, 0.05, car.z);

    this.renderer.render(this.scene, this.camera);
  }

  // ---------- static street ----------
  private buildStatic() {
    const std = (color: THREE.Color, rough = 0.95) =>
      new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
    const add = (
      geos: THREE.BufferGeometry[],
      mat: THREE.Material,
      shadow = { cast: false, receive: true },
    ) => {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      mesh.castShadow = shadow.cast;
      mesh.receiveShadow = shadow.receive;
      this.scene.add(mesh);
      return mesh;
    };
    add([flat(420, 340, 0, -0.02, 0)], std(S.plaza));

    const asphalt: THREE.BufferGeometry[] = [],
      lane: THREE.BufferGeometry[] = [],
      walk: THREE.BufferGeometry[] = [],
      kerb: THREE.BufferGeometry[] = [],
      paint: THREE.BufferGeometry[] = [];
    const crossX = [-54, 54];
    for (const z0 of STREET_Z) {
      asphalt.push(flat(X1 - X0, 2 * ROAD_HALF, 0, 0, z0));
      for (const s of [-1, 1]) {
        lane.push(
          flat(
            X1 - X0,
            BAY_DEPTH,
            0,
            0.005,
            z0 + s * (ROAD_HALF + BAY_DEPTH / 2),
          ),
        );
        // Pavement and kerb, broken where the cross roads meet the street.
        for (const [a, b] of [
          [X0, -60],
          [-48, 48],
          [60, X1],
        ]) {
          walk.push(
            slab(b - a, 0.14, WALK, (a + b) / 2, 0, z0 + s * (KERB + WALK / 2)),
          );
          kerb.push(
            slab(b - a, 0.16, 0.22, (a + b) / 2, 0, z0 + s * (KERB + 0.11)),
          );
        }
        // Parking lane edge and bay dividers.
        paint.push(flat(2 * END_X, 0.12, 0, 0.012, z0 + s * ROAD_HALF));
        for (let k = 0; k <= PER_SIDE; k++)
          paint.push(
            flat(
              0.12,
              BAY_DEPTH - 0.3,
              -END_X + k * BAY_LEN,
              0.012,
              z0 + s * (ROAD_HALF + BAY_DEPTH / 2 + 0.15),
            ),
          );
      }
      // Centre line: dashes.
      for (let x = X0; x < X1; x += 6)
        paint.push(flat(3, 0.14, x + 1.5, 0.012, z0));
      // Zebra crossings between the last bay and the cross road.
      for (const cx of [-46, 46])
        for (let k = -3; k <= 3; k++)
          paint.push(flat(2.4, 0.55, cx, 0.013, z0 + k * 1.15));
    }
    for (const x of crossX) {
      asphalt.push(flat(12, 240, x, 0.002, 0));
      for (let z = -118; z < 118; z += 6)
        paint.push(flat(0.14, 3, x, 0.013, z + 1.5));
    }
    add(asphalt, std(S.asphalt, 0.9));
    add(lane, std(S.lane, 0.92));
    add(walk, std(S.sidewalk));
    add(kerb, std(S.kerb, 0.8));
    add(
      paint,
      new THREE.MeshStandardMaterial({
        color: S.marking,
        roughness: 0.7,
        emissive: S.marking,
        emissiveIntensity: 0.08,
      }),
    );

    this.city = buildCity(this.scene, X0, X1);

    // Lamp posts that carry the two gateways.
    for (const g of GATEWAYS) {
      const base = POLE(g);
      const head = sitePos(g);
      const pole = new THREE.Mesh(
        mergeGeometries([
          new THREE.CylinderGeometry(0.14, 0.2, head.y, 10)
            .translate(base.x, head.y / 2, base.z)
            .toNonIndexed(),
          new THREE.BoxGeometry(0.16, 0.16, Math.abs(head.z - base.z) + 0.4)
            .translate(base.x, head.y, (head.z + base.z) / 2)
            .toNonIndexed(),
          new THREE.BoxGeometry(0.9, 0.34, 0.9)
            .translate(head.x, head.y - 0.1, head.z)
            .toNonIndexed(),
        ]),
        new THREE.MeshStandardMaterial({
          color: S.pole,
          roughness: 0.5,
          metalness: 0.4,
        }),
      );
      pole.castShadow = true;
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.06, 0.7).translate(
          head.x,
          head.y - 0.29,
          head.z,
        ),
        new THREE.MeshBasicMaterial({
          color: mix(C.cyan, "#ffffff", 0.6),
          toneMapped: false,
        }),
      );
      // The pool of light the lamp throws at night.
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(9, 40)
          .rotateX(-Math.PI / 2)
          .translate(head.x, 0.03, head.z + 1),
        new THREE.MeshBasicMaterial({
          map: glowTexture(),
          color: mix(C.cyan, "#ffffff", 0.5),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      this.lampPools.push(pool);
      this.scene.add(pole, lamp, pool);
    }
  }

  dispose() {
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function frameGeometry(w: number, d: number, t: number) {
  return mergeGeometries([
    flat(w, t, 0, 0, -d / 2),
    flat(w, t, 0, 0, d / 2),
    flat(t, d, -w / 2, 0, 0),
    flat(t, d, w / 2, 0, 0),
  ]);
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
