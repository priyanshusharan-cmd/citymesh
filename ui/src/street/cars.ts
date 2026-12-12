// Cars, drawn with instancing: a few draw calls per car model, however many
// cars are on the street. Poses come from the simulation; this file only adds
// what a viewer reads as "a real car": the model, lights, wheels, body pitch
// and the settle when it parks.
//
// Six models. Parking drivers come in hatchbacks, sedans, SUVs and taxis; the
// through traffic also has delivery vans and Bengaluru's green-and-yellow
// auto-rickshaws, which don't use the parking bays.
//
// Lights follow what a real car does:
//   headlights  - daytime running lights by day, full beam at night with a
//                 pool of light on the road ahead; off when parked
//   tail lights - on at night, bright when braking or held at a stop
//   reverse     - white while backing into a bay
//   indicators  - blink front and rear while signalling
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Car } from "../../sim/street/traffic";
import { C, paints, scene } from "./palette";

const MAX = 640; // simulated cars, through traffic and the city's parked cars

type Kind = "hatch" | "sedan" | "suv" | "taxi" | "van" | "auto";
type Spec = {
  L: number; // length
  W: number; // width
  H: number; // roof height
  belt: number; // height of the window line
  nose: number; // height of the bonnet's front edge
  tail: number; // height of the rear's top edge
  hood: number; // x where the windscreen meets the bonnet
  roofF: number; // x of the roof's front edge
  roofR: number; // x of the roof's rear edge
  rear: number; // x where the rear glass meets the body
  trunk: boolean; // a sedan's boot behind the rear glass
  ride: number; // body's lowest point
  wheelR: number;
  wheels: [number, number][]; // x, z of each wheel
  headY: number; // light heights
  tailY: number;
};

const SPECS: Record<Exclude<Kind, "auto">, Spec> = {
  hatch: {
    L: 4.0,
    W: 1.72,
    H: 1.48,
    belt: 0.95,
    nose: 0.74,
    tail: 0.92,
    hood: 0.95,
    roofF: 0.2,
    roofR: -1.45,
    rear: -1.86,
    trunk: false,
    ride: 0.3,
    wheelR: 0.32,
    wheels: [
      [1.3, -0.74],
      [1.3, 0.74],
      [-1.28, -0.74],
      [-1.28, 0.74],
    ],
    headY: 0.72,
    tailY: 0.86,
  },
  sedan: {
    L: 4.6,
    W: 1.8,
    H: 1.44,
    belt: 0.92,
    nose: 0.7,
    tail: 0.9,
    hood: 0.98,
    roofF: 0.25,
    roofR: -1.0,
    rear: -1.55,
    trunk: true,
    ride: 0.28,
    wheelR: 0.33,
    wheels: [
      [1.42, -0.78],
      [1.42, 0.78],
      [-1.38, -0.78],
      [-1.38, 0.78],
    ],
    headY: 0.7,
    tailY: 0.82,
  },
  suv: {
    L: 4.6,
    W: 1.88,
    H: 1.78,
    belt: 1.12,
    nose: 0.98,
    tail: 1.1,
    hood: 1.05,
    roofF: 0.45,
    roofR: -2.0,
    rear: -2.22,
    trunk: false,
    ride: 0.42,
    wheelR: 0.4,
    wheels: [
      [1.45, -0.8],
      [1.45, 0.8],
      [-1.4, -0.8],
      [-1.4, 0.8],
    ],
    headY: 0.95,
    tailY: 1.0,
  },
  taxi: {
    L: 4.6,
    W: 1.8,
    H: 1.44,
    belt: 0.92,
    nose: 0.7,
    tail: 0.9,
    hood: 0.98,
    roofF: 0.25,
    roofR: -1.0,
    rear: -1.55,
    trunk: true,
    ride: 0.28,
    wheelR: 0.33,
    wheels: [
      [1.42, -0.78],
      [1.42, 0.78],
      [-1.38, -0.78],
      [-1.38, 0.78],
    ],
    headY: 0.7,
    tailY: 0.82,
  },
  van: {
    L: 4.9,
    W: 1.92,
    H: 2.05,
    belt: 1.15,
    nose: 0.95,
    tail: 1.9,
    hood: 1.75,
    roofF: 1.3,
    roofR: -2.38,
    rear: -2.4,
    trunk: false,
    ride: 0.38,
    wheelR: 0.36,
    wheels: [
      [1.65, -0.82],
      [1.65, 0.82],
      [-1.55, -0.82],
      [-1.55, 0.82],
    ],
    headY: 0.85,
    tailY: 1.0,
  },
};
// The auto-rickshaw is its own shape (see autoGeometry); these are its dimensions.
const AUTO: Spec = {
  L: 2.7,
  W: 1.4,
  H: 1.8,
  belt: 1.0,
  nose: 0.9,
  tail: 1.0,
  hood: 0.9,
  roofF: 0.75,
  roofR: -1.2,
  rear: -1.25,
  trunk: false,
  ride: 0.26,
  wheelR: 0.24,
  wheels: [
    [1.0, 0],
    [-0.8, -0.6],
    [-0.8, 0.6],
  ],
  headY: 0.95,
  tailY: 0.6,
};
const spec = (k: Kind) => (k === "auto" ? AUTO : SPECS[k]);

const TRIM = new THREE.Color("#2a2c30"); // bumpers, cladding
const BLACK = new THREE.Color("#131416");
const PLATE = new THREE.Color("#f1f1ec");
const WHITE = new THREE.Color("#ffffff");
const TAXI = new THREE.Color("#e9b824");

/** Pick a model from the car's paint number, so a car keeps its model all run. */
function kindOf(car: Car): Kind {
  const r = (car.paint % 100) / 100;
  if (car.id < 0)
    return r < 0.2
      ? "auto"
      : r < 0.3
        ? "van"
        : r < 0.5
          ? "hatch"
          : r < 0.7
            ? "sedan"
            : r < 0.9
              ? "suv"
              : "taxi";
  return r < 0.36 ? "hatch" : r < 0.64 ? "sedan" : r < 0.9 ? "suv" : "taxi";
}

// ---------- geometry ----------

function colour(g: THREE.BufferGeometry, c: THREE.Color) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.deleteAttribute("uv");
  return g;
}
function box(
  l: number,
  h: number,
  w: number,
  x: number,
  y: number,
  z: number,
  c: THREE.Color,
) {
  return colour(new THREE.BoxGeometry(l, h, w).translate(x, y, z), c);
}
function side(
  points: [number, number][],
  width: number,
  bevel: number,
  c: THREE.Color,
) {
  const g = new THREE.ExtrudeGeometry(
    new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))),
    {
      depth: width,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 4,
    },
  );
  g.translate(0, 0, -width / 2);
  return colour(g, c);
}

/** Painted body: white vertex colour, so the instance colour is the paint. */
function bodyOf(s: Spec) {
  const { L, W, H, belt, nose, tail, hood, roofF, roofR, rear, trunk, ride } =
    s;
  const lower: [number, number][] = [
    [-L / 2 + 0.1, ride],
    [L / 2 - 0.1, ride],
    [L / 2, ride + 0.2],
    [L / 2, nose],
    [hood, belt],
    [rear, belt],
    ...(trunk ? ([[-L / 2 + 0.06, belt - 0.03]] as [number, number][]) : []),
    [-L / 2, tail],
    [-L / 2, ride + 0.2],
  ];
  const parts = [
    side(lower, W - 0.1, 0.05, WHITE),
    box(roofF - roofR + 0.12, 0.07, W - 0.18, (roofF + roofR) / 2, H, 0, WHITE),
  ];
  // Pillars between the windows, painted like the body.
  const bx = (roofF + roofR) / 2 + 0.15;
  for (const z of [-1, 1])
    parts.push(
      box(0.12, H - belt, 0.05, bx, (H + belt) / 2, (z * (W - 0.2)) / 2, WHITE),
    );
  return mergeGeometries(parts);
}

/** Unpainted details: bumpers, grille, plates, mirrors, cladding, handles. */
function detailOf(s: Spec, kind: Kind) {
  const { L, W, H, belt, hood, ride, headY, tailY } = s;
  const parts = [
    box(0.24, 0.26, W - 0.02, L / 2 - 0.08, ride + 0.13, 0, TRIM), // front bumper
    box(0.24, 0.26, W - 0.02, -L / 2 + 0.08, ride + 0.13, 0, TRIM), // rear bumper
    box(0.05, 0.16, W * 0.42, L / 2 + 0.01, headY - 0.02, 0, BLACK), // grille
    box(0.04, 0.12, 0.5, L / 2 + 0.05, ride + 0.16, 0, PLATE), // number plates
    box(0.04, 0.12, 0.5, -L / 2 - 0.05, tailY - 0.24, 0, PLATE),
    box(L - 1.2, 0.12, W + 0.01, 0, ride + 0.06, 0, TRIM), // side cladding
  ];
  for (const z of [-1, 1]) {
    parts.push(
      box(0.18, 0.1, 0.14, hood - 0.08, belt + 0.07, z * (W / 2 + 0.05), BLACK),
    ); // mirrors
    for (const x of [0.3, -0.7])
      parts.push(
        box(0.16, 0.03, 0.02, x, belt - 0.12, z * (W / 2 - 0.04), TRIM),
      ); // handles
  }
  // Wheel arches, door shut-lines, a chrome strip, headlight housings and the
  // lower air intake: the details that make a box read as a car up close.
  const CHROME = new THREE.Color("#c9ced3");
  for (const [wx] of s.wheels)
    for (const z of [-1, 1])
      parts.push(
        colour(
          new THREE.CylinderGeometry(
            s.wheelR + 0.07,
            s.wheelR + 0.07,
            0.06,
            14,
            1,
            false,
            0,
            Math.PI,
          )
            .rotateX(Math.PI / 2)
            .rotateZ(Math.PI / 2)
            .translate(wx, s.wheelR, z * (W / 2 - 0.01)),
          BLACK,
        ),
      );
  for (const z of [-1, 1]) {
    for (const x of [
      hood - 0.15,
      (s.roofF + s.roofR) / 2 + 0.15,
      s.rear + 0.15,
    ])
      parts.push(
        box(
          0.025,
          belt - ride - 0.18,
          0.012,
          x,
          (belt + ride + 0.1) / 2,
          z * (W / 2 - 0.035),
          BLACK,
        ),
      );
    parts.push(
      box(
        hood - s.rear,
        0.03,
        0.012,
        (hood + s.rear) / 2,
        belt - 0.02,
        z * (W / 2 - 0.035),
        CHROME,
      ),
    );
    parts.push(
      box(0.04, 0.2, 0.36, L / 2 - 0.01, headY, z * (W / 2 - 0.3), CHROME),
    ); // headlight housing
    parts.push(
      box(0.04, 0.2, 0.34, -L / 2 + 0.01, tailY, z * (W / 2 - 0.27), BLACK),
    ); // tail-light housing
  }
  parts.push(box(0.04, 0.1, W * 0.55, L / 2 + 0.02, ride + 0.3, 0, BLACK)); // lower intake
  if (kind === "sedan")
    parts.push(box(0.03, 0.35, 0.03, s.roofR + 0.1, s.H + 0.17, 0.3, BLACK)); // antenna
  if (kind === "suv")
    for (const z of [-1, 1])
      parts.push(
        box(
          s.roofF - s.roofR - 0.3,
          0.05,
          0.06,
          (s.roofF + s.roofR) / 2,
          H + 0.08,
          z * (W / 2 - 0.2),
          BLACK,
        ),
      );
  if (kind === "taxi") {
    parts.push(
      box(
        0.5,
        0.2,
        0.32,
        (s.roofF + s.roofR) / 2,
        H + 0.13,
        0,
        new THREE.Color("#f2c230"),
      ),
    );
    parts.push(
      box(0.52, 0.06, 0.34, (s.roofF + s.roofR) / 2, H + 0.06, 0, BLACK),
    );
  }
  return mergeGeometries(parts);
}

function glassOf(s: Spec) {
  const pts: [number, number][] = [
    [s.hood, s.belt],
    [s.roofF, s.H],
    [s.roofR, s.H],
    [s.rear, s.belt],
  ];
  return side(pts, s.W - 0.22, 0.02, WHITE);
}

/** The auto-rickshaw: green body, yellow canopy, open sides, three wheels. */
function autoGeometry() {
  const green = new THREE.Color("#2d7a3c");
  const yellow = new THREE.Color("#f2c230");
  const body = mergeGeometries([
    box(2.5, 0.3, 1.34, -0.1, 0.45, 0, green), // floor pan
    side(
      [
        [0.7, 0.3],
        [1.3, 0.3],
        [1.35, 0.95],
        [0.85, 1.05],
        [0.7, 1.0],
      ],
      1.1,
      0.04,
      green,
    ), // nose
    box(2.05, 0.1, 1.42, -0.22, 1.78, 0, yellow), // canopy roof
    box(0.08, 1.15, 1.4, -1.24, 1.2, 0, yellow), // canopy back
    box(0.9, 0.5, 1.3, -0.8, 0.8, 0, BLACK), // rear seat
    ...[-1, 1].map((z) => box(0.06, 0.8, 0.06, 0.8, 1.38, z * 0.66, BLACK)), // front posts
    box(0.04, 0.12, 0.45, 1.37, 0.55, 0, PLATE),
  ]);
  const glass = box(0.05, 0.62, 1.1, 0.86, 1.38, 0, WHITE);
  return { body, glass, detail: box(0.3, 0.05, 0.5, 0.2, 1.0, 0, BLACK) }; // handlebar
}

// Light lenses, in "unit car" space: x and z are fractions of the length and
// width, y is metres from the light's own height (each model's headY / tailY).
function unitBoxes(list: [number, number, number, number, number, number][]) {
  return mergeGeometries(
    list.map(([x, y, z, l, h, w]) =>
      new THREE.BoxGeometry(l, h, w).translate(x, y, z).toNonIndexed(),
    ),
  );
}

type Smooth = {
  pitch: number;
  wheel: number;
  steer: number;
  settle: number;
  mode: Car["mode"];
};
type Model = {
  kind: Kind;
  s: Spec;
  body: THREE.InstancedMesh;
  glass: THREE.InstancedMesh;
  detail: THREE.InstancedMesh;
  n: number;
};

export class Cars {
  readonly group = new THREE.Group();
  private models: Model[] = [];
  private wheels: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private beam: THREE.InstancedMesh; // light on the road ahead at night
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
    const paintMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.45,
      transparent: true,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: scene.glass,
      roughness: 0.08,
      metalness: 0.75,
      transparent: true,
    });
    const detailMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.6,
      metalness: 0.2,
      transparent: true,
    });
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, count = MAX) => {
      const im = new THREE.InstancedMesh(g, m, count);
      im.castShadow = im.receiveShadow = true;
      return im;
    };
    for (const kind of [
      "hatch",
      "sedan",
      "suv",
      "taxi",
      "van",
      "auto",
    ] as Kind[]) {
      const s = spec(kind);
      const g =
        kind === "auto"
          ? autoGeometry()
          : { body: bodyOf(s), glass: glassOf(s), detail: detailOf(s, kind) };
      this.models.push({
        kind,
        s,
        body: mesh(g.body, paintMat),
        glass: mesh(g.glass, glassMat),
        detail: mesh(g.detail, detailMat),
        n: 0,
      });
    }
    this.wheels = mesh(
      mergeGeometries([
        colour(
          new THREE.CylinderGeometry(1, 1, 0.24, 16).rotateX(Math.PI / 2),
          scene.tyre,
        ),
        colour(
          new THREE.CylinderGeometry(0.62, 0.62, 0.26, 12).rotateX(Math.PI / 2),
          new THREE.Color("#9ea3a8"),
        ), // hub
      ]),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.8,
        transparent: true,
      }),
      MAX * 4,
    );
    const lit = (g: THREE.BufferGeometry) => {
      const im = new THREE.InstancedMesh(
        g,
        new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true }),
        MAX,
      );
      return im;
    };
    // Headlights: a lens each side with a running-light strip above it.
    this.head = lit(
      unitBoxes([
        [0.502, 0, -0.33, 0.012, 0.13, 0.17],
        [0.502, 0, 0.33, 0.012, 0.13, 0.17],
        [0.503, 0.09, -0.33, 0.01, 0.025, 0.19],
        [0.503, 0.09, 0.33, 0.01, 0.025, 0.19],
      ]),
    );
    this.tail = lit(
      unitBoxes([
        [-0.502, 0, -0.36, 0.012, 0.13, 0.2],
        [-0.502, 0, 0.36, 0.012, 0.13, 0.2],
      ]),
    );
    this.reverse = lit(
      unitBoxes([
        [-0.503, -0.12, -0.2, 0.01, 0.06, 0.08],
        [-0.503, -0.12, 0.2, 0.01, 0.06, 0.08],
      ]),
    );
    this.left = lit(
      unitBoxes([
        [0.5, -0.06, -0.46, 0.02, 0.06, 0.05],
        [-0.5, 0.0, -0.47, 0.02, 0.07, 0.05],
      ]),
    );
    this.right = lit(
      unitBoxes([
        [0.5, -0.06, 0.46, 0.02, 0.06, 0.05],
        [-0.5, 0.0, 0.47, 0.02, 0.07, 0.05],
      ]),
    );
    this.beam = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(11, 5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: beamTexture(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
      MAX,
    );
    // Soft contact shadow: grounds the car even where the sun's shadow is faint.
    this.blob = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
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
    this.blob.renderOrder = 1;
    this.beam.renderOrder = 1;
    const all = [
      this.blob,
      this.beam,
      this.halo,
      this.wheels,
      this.head,
      this.tail,
      this.reverse,
      this.left,
      this.right,
      ...this.models.flatMap((m) => [m.body, m.glass, m.detail]),
    ];
    for (const im of all) {
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.count = 0;
      this.group.add(im);
    }
    for (const im of [
      this.head,
      this.tail,
      this.reverse,
      this.left,
      this.right,
      this.beam,
      ...this.models.map((m) => m.body),
    ])
      im.setColorAt(0, new THREE.Color());
  }

  /**
   * alpha: 0..1 between the previous and the current simulation step.
   * dt: real seconds since the last frame. night: 0 (day) to 1 (night).
   */
  update(cars: Car[], alpha: number, dt: number, now: number, night: number) {
    let n = 0;
    this.drawn = [];
    for (const m of this.models) m.n = 0;
    const blinkOn = Math.floor(now * 2.8) % 2 === 0;
    const seen = new Set<number>();
    for (const car of cars) {
      if (car.mode === "loop" || car.mode === "queued" || n >= MAX) continue;
      seen.add(car.id);
      const kind = kindOf(car);
      const model = this.models.find((m) => m.kind === kind)!;
      const s = model.s;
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
      st.wheel += ((backwards ? -1 : 1) * car.v * dt) / s.wheelR;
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
      const carM = this.m.clone();
      model.body.setMatrixAt(model.n, carM);
      model.glass.setMatrixAt(model.n, carM);
      model.detail.setMatrixAt(model.n, carM);
      model.body.setColorAt(
        model.n,
        kind === "taxi"
          ? TAXI
          : kind === "auto"
            ? WHITE
            : paints[car.paint % paints.length],
      );
      model.n++;

      // Lights: each set scaled to this model's length and width, at its own height.
      const lamp = (im: THREE.InstancedMesh, y: number) =>
        im.setMatrixAt(
          n,
          carM
            .clone()
            .multiply(
              this.part.compose(
                this.v.set(0, y, 0),
                new THREE.Quaternion(),
                this.s.set(s.L, 1, s.W),
              ),
            ),
        );
      lamp(this.head, s.headY);
      lamp(this.tail, s.tailY);
      lamp(this.reverse, s.tailY);
      lamp(this.left, (s.headY + s.tailY) / 2);
      lamp(this.right, (s.headY + s.tailY) / 2);
      const flatQ = new THREE.Quaternion().setFromEuler(this.e.set(0, -h, 0));
      this.blob.setMatrixAt(
        n,
        this.part.compose(
          this.v.set(x, 0.02, z),
          flatQ,
          this.s.set(s.L * 1.12, 1, s.W * 1.35),
        ),
      );
      const ahead = new THREE.Vector3(s.L / 2 + 5.3, 0, 0).applyQuaternion(
        flatQ,
      );
      this.beam.setMatrixAt(
        n,
        this.part.compose(
          this.v.set(x + ahead.x, 0.035, z + ahead.z),
          flatQ,
          this.s.set(1, 1, s.W / 1.8),
        ),
      );
      const circling = car.searches > 0 && car.parkedAt === null;
      this.halo.setMatrixAt(
        n,
        circling ? this.part.makeTranslation(x, 0.03, z) : this.hidden,
      );

      // Wheels: spin with distance; the front ones also steer.
      for (let w = 0; w < 4; w++) {
        const at = s.wheels[w];
        if (!at) {
          this.wheels.setMatrixAt(n * 4 + w, this.hidden);
          continue;
        }
        const front = at[0] > 0;
        this.e.set(0, front ? -st.steer : 0, -st.wheel);
        this.part.compose(
          this.v.set(at[0], s.wheelR, at[1]),
          this.q.setFromEuler(this.e),
          this.s.set(s.wheelR, s.wheelR, 1),
        );
        this.wheels.setMatrixAt(n * 4 + w, carM.clone().multiply(this.part));
      }

      // Light colours are brightness (MeshBasic, not tone mapped).
      const parked = car.mode === "parked" || car.mode === "waiting";
      const braking =
        !parked && (car.accel < -0.4 || car.v < 0.3) && car.mode !== "pullout";
      this.head.setColorAt(
        n,
        this.col
          .set("#eef6ff")
          .multiplyScalar(parked ? 0.06 : 0.55 + 1.1 * night),
      );
      this.beam.setColorAt(
        n,
        this.col
          .set("#ffe7c0")
          .multiplyScalar(parked || backwards ? 0 : 0.42 * night),
      );
      this.tail.setColorAt(
        n,
        this.col
          .set("#ff2a20")
          .multiplyScalar(parked ? 0.12 : braking ? 1.8 : 0.22 + 0.55 * night),
      );
      this.reverse.setColorAt(
        n,
        this.col.set("#ffffff").multiplyScalar(backwards ? 1.4 : 0.07),
      );
      const amber = (on: boolean) =>
        this.col.set("#ff9f1c").multiplyScalar(on ? 1.6 : 0.1);
      this.left.setColorAt(n, amber(car.blinker === -1 && blinkOn));
      this.right.setColorAt(n, amber(car.blinker === 1 && blinkOn));
      this.drawn.push({ id: car.id, x, z });
      n++;
    }
    for (const id of this.state.keys())
      if (!seen.has(id)) this.state.delete(id);
    for (const im of [
      this.head,
      this.tail,
      this.reverse,
      this.left,
      this.right,
      this.blob,
      this.beam,
      this.halo,
    ]) {
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    for (const m of this.models)
      for (const im of [m.body, m.glass, m.detail]) {
        im.count = m.n;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    this.wheels.count = n * 4;
    this.wheels.instanceMatrix.needsUpdate = true;
    // The halo breathes slowly so a circling car is easy to spot in a crowd.
    (this.halo.material as THREE.MeshBasicMaterial).opacity = this.reduced
      ? 0.7
      : 0.5 + 0.3 * Math.sin(now * 3.2);
    const solid = [
      this.wheels,
      this.head,
      this.tail,
      this.reverse,
      this.left,
      this.right,
      ...this.models.flatMap((m) => [m.body, m.glass, m.detail]),
    ];
    for (const im of solid) {
      const mat = im.material as THREE.Material & { opacity: number };
      mat.opacity = this.ghost;
      mat.depthWrite = this.ghost > 0.9;
    }
    (this.blob.material as THREE.MeshBasicMaterial).opacity = 0.55 * this.ghost;
    (this.beam.material as THREE.MeshBasicMaterial).opacity = this.ghost;
  }
}

function blobTexture() {
  // A radial fade on a square canvas; the plane stretches it into an ellipse.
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

function beamTexture() {
  // The light a pair of headlights throws on the road: a cone that starts at
  // the bumper, widens and fades with distance, and is zero at every edge of
  // the plane, so no rectangle ever shows.
  const W = 128,
    H = 64;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const img = g.createImageData(W, H);
  for (let x = 0; x < W; x++)
    for (let y = 0; y < H; y++) {
      const u = x / (W - 1); // 0 at the bumper, 1 far down the road
      const v = (y / (H - 1)) * 2 - 1; // -1..1 across
      const spread = 0.28 + 0.62 * u; // the cone widens
      const across = Math.max(0, 1 - (v / spread) ** 2);
      const along = Math.min(1, u * 9) * (1 - u) ** 1.6; // soft start, long fade
      const a = Math.max(0, Math.min(1, across * along * 1.6));
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}
