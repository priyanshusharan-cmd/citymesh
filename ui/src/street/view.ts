// The 3D street: three parallel shopping streets in the Commercial Street area,
// built once, then updated every frame from the live simulation.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { StreetWorld } from "../../sim/street/world";
import {
  BAY_DEPTH,
  BAY_LEN,
  GATEWAYS,
  SENSORS,
  STREET_Z,
  bays,
} from "../../sim/street/mesh";
import { Ambient } from "./ambient";
import { Cars } from "./cars";
import { People } from "./people";
import { Props } from "./props";
import { Backbone } from "./backbone";
import { MapNav } from "./navigate";
import { buildCity, type City } from "./city";
import { REACH, roadGeometry } from "./roads";
import { POLE, Radio, sitePos } from "./radio";
import { C, mix, scene as S } from "./palette";

const DUSK_SUN = new THREE.Color("#ffad6b");
const WORLD = 190; // how far from the centre the camera may roam: anywhere in the built city
const DAY_HEMI = mix("#ffffff", "#b9d3e6", 0.6);
const NIGHT_HEMI = new THREE.Color("#7f97c9");
const NIGHT_GROUND = new THREE.Color("#2b3346");
const DUSK_SKY = new THREE.Color("#f2a77c");

export type Lens = "street" | "radio" | "signs";
export type Pick =
  { kind: "bay"; id: number } | { kind: "car"; id: number } | null;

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

export class StreetView {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 1800);
  readonly controls: OrbitControls;
  private scene = new THREE.Scene();
  private hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private moon = new THREE.DirectionalLight("#9fb6ff", 0);
  private props = new Props();
  private backbone = new Backbone();
  private stars: THREE.Points;
  private keys = new Set<string>();
  private nav!: MapNav;
  private spin = 0; // radians still to turn, eased in over a few frames
  private abort = new AbortController();
  private people = new People();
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
    this.scene.fog = new THREE.Fog(S.sky.clone(), 190, 420);
    this.hemi.color = mix("#ffffff", "#b9d3e6", 0.6);
    this.hemi.groundColor = S.grassDark.clone();
    this.sun.position.set(-50, 95, 60);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(3072, 3072);
    const sc = this.sun.shadow.camera;
    sc.left = -150;
    sc.right = 150;
    sc.top = 120;
    sc.bottom = -120;
    sc.far = 260;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.moon.position.set(-80, 150, -60);
    this.scene.add(
      this.hemi,
      this.sun,
      this.moon,
      this.props.group,
      this.people.group,
      this.backbone.group,
      this.sun.target,
    );
    // Stars, faded in at night: a few hundred points on a dome beyond the fog.
    const starPos: number[] = [];
    for (let k = 0; k < 600; k++) {
      const a = Math.random() * Math.PI * 2,
        el = 0.12 + Math.random() * 1.3;
      starPos.push(
        Math.cos(a) * Math.cos(el) * 800,
        Math.sin(el) * 800,
        Math.sin(a) * Math.cos(el) * 800,
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(starPos, 3),
    );
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: "#dfe8ff",
        size: 1.6,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
      }),
    );
    this.scene.add(this.stars);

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
    // Zoom from a kerb-side close-up to the whole city, towards whatever is under the cursor.
    this.controls.minDistance = 5;
    this.controls.maxDistance = 520;
    this.controls.maxPolarAngle = 1.42;
    this.controls.screenSpacePanning = false;
    // Mouse and trackpad are handled by MapNav (navigate.ts); OrbitControls
    // keeps right-drag to turn, and touch screens. W A S D / arrows, Q E too.
    this.controls.enableZoom = false;
    this.controls.mouseButtons = {
      LEFT: -1 as THREE.MOUSE,
      MIDDLE: -1 as THREE.MOUSE,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.nav = new MapNav(
      this.camera,
      this.controls.target,
      this.renderer.domElement,
      WORLD,
      () => (this.fly = null),
      this.abort.signal,
    );
    this.controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    const typing = (e: KeyboardEvent) =>
      ["INPUT", "SELECT", "TEXTAREA"].includes(
        (e.composedPath()[0] as HTMLElement)?.tagName,
      );
    addEventListener(
      "keydown",
      (e) => {
        if (!typing(e) && !e.metaKey && !e.ctrlKey) this.keys.add(e.code);
      },
      { signal: this.abort.signal },
    );
    addEventListener("keyup", (e) => this.keys.delete(e.code), {
      signal: this.abort.signal,
    });
    addEventListener("blur", () => this.keys.clear(), {
      signal: this.abort.signal,
    });
    this.controls.addEventListener("change", () => {
      // Keep the target over the district so the street can't be lost off screen.
      const t = this.controls.target;
      t.x = THREE.MathUtils.clamp(t.x, -WORLD, WORLD);
      t.z = THREE.MathUtils.clamp(t.z, -WORLD, WORLD);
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
    this.keyMove(dt);
    this.nav.step(dt);
    if (Math.abs(this.spin) > 1e-4) {
      const step = this.spin * Math.min(1, dt * 7);
      this.nav.turn(step, 0);
      this.spin -= step;
    }
    this.controls.update();

    // ---- light follows the clock: a sun that rises in the east (+x) at 06:00,
    // passes a little to the south, and sets in the west at 19:00 ----
    const arc = (Math.PI * (w.hour - 6)) / 13;
    const el = Math.sin(arc); // the sun's height; below 0 at night
    const day = THREE.MathUtils.smoothstep(el, -0.08, 0.22);
    const warm = day * (1 - THREE.MathUtils.smoothstep(el, 0.05, 0.4)); // dawn, dusk
    const night = 1 - day;
    // A data lens dims the world a little, so routes and signs carry the frame.
    const dimTo = this.lens === "street" ? 1 : 0.55;
    this.dim += (dimTo - this.dim) * (this.reduced ? 1 : 1 - Math.exp(-dt * 5));
    const focus = this.controls.target;
    this.sun.position.set(
      focus.x + Math.cos(arc) * 170,
      Math.max(el, 0.06) * 200 + 8,
      focus.z + 70,
    );
    this.sun.target.position.set(focus.x, 0, focus.z);
    this.sun.intensity = 2.5 * day * this.dim;
    this.sun.color.set("#fff4e6").lerp(DUSK_SUN, warm);
    // Night is moonlit blue, never black: the street must stay readable.
    this.moon.intensity = 0.9 * night * this.dim;
    this.hemi.intensity = (0.62 + 0.88 * day) * this.dim;
    this.hemi.color.copy(NIGHT_HEMI).lerp(DAY_HEMI, day);
    this.hemi.groundColor.copy(NIGHT_GROUND).lerp(S.grassDark, day);
    this.renderer.toneMappingExposure = 1 + 0.25 * night;
    (this.stars.material as THREE.PointsMaterial).opacity =
      THREE.MathUtils.smoothstep(night, 0.5, 1) * 0.9;
    this.backbone.update(
      dt,
      this.lens === "radio" ? 1 : this.lens === "street" ? 0.3 : 0.1,
      night,
    );
    const sky = this.scene.background as THREE.Color;
    sky
      .copy(S.skyNight)
      .lerp(S.sky, day)
      .lerp(DUSK_SKY, warm * 0.55)
      .multiplyScalar(0.45 + 0.55 * this.dim);
    (this.scene.fog as THREE.Fog).color.copy(sky);
    this.city.setNight(night);
    this.props.update(w.t, night);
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
    this.people.update(simDt, w.t, this.reduced);
    this.ambient.update(simDt, w.t, w.traffic.cars, this.people.walkers);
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
    // Paving under the built city; fields beyond it, fading into the fog.
    add([flat(470, 420, 0, -0.02, 0)], std(S.plaza));
    add([flat(2400, 2400, 0, -0.04, 0)], std(S.grassDark));

    const { asphalt, lane, walk, kerb, paint, hedge, grass } = roadGeometry();
    add(hedge, std(S.leaf[2], 0.9), { cast: true, receive: true });
    add(grass, std(S.grass));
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

    this.city = buildCity(this.scene);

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

  /** W A S D / arrows glide across the ground at a speed that suits the zoom; Q E turn. */
  private keyMove(dt: number) {
    if (!this.keys.size || this.fly) return;
    const k = this.keys;
    const f =
      (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) -
      (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const r =
      (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) -
      (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const turn = (k.has("KeyE") ? 1 : 0) - (k.has("KeyQ") ? 1 : 0);
    const cam = this.camera.position,
      t = this.controls.target;
    if (turn) {
      const off = cam
        .clone()
        .sub(t)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), turn * dt * 1.2);
      cam.copy(t).add(off);
    }
    if (!f && !r) return;
    const fwd = t.clone().sub(cam).setY(0).normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const speed = Math.max(20, cam.distanceTo(t) * 0.9) * dt;
    const move = fwd
      .multiplyScalar(f * speed)
      .add(right.multiplyScalar(r * speed));
    const nx = THREE.MathUtils.clamp(t.x + move.x, -WORLD, WORLD);
    const nz = THREE.MathUtils.clamp(t.z + move.z, -WORLD, WORLD);
    cam.x += nx - t.x;
    cam.z += nz - t.z;
    t.x = nx;
    t.z = nz;
  }

  /** The city-wide mesh, for the panel's failure test. */
  get mesh() {
    return this.backbone;
  }

  /** Break or repair the city mesh node under a screen point. */
  cityToggle(x: number, y: number, repair: boolean) {
    this.ray.setFromCamera(
      new THREE.Vector2((x / this.size.w) * 2 - 1, -(y / this.size.h) * 2 + 1),
      this.camera,
    );
    const p = new THREE.Vector3();
    if (
      this.ray.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
        p,
      )
    )
      this.backbone.toggleNear(p, repair);
  }

  /** Turn the view round its centre, smoothly (the toolbar's turn buttons). */
  turnBy(rad: number) {
    this.fly = null;
    this.spin += rad;
  }

  dispose() {
    this.abort.abort();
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
