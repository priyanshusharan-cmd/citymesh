// The district around the parking streets: building blocks with windows and
// shop fronts, rooftop water tanks, street trees, lamps and the parks at the
// edge. Pure scenery: the simulation never reads any of it.
//
// Buildings stand only where the radio model has walls (mesh.ts): between two
// streets they leave the mid-block lane and both ends open, the gaps the radio
// uses. Heights are kept low enough to see every kerb from the default camera.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BAY_DEPTH, CROSS_X, ROAD_HALF, STREET_Z } from "../../sim/street/mesh";
import { noise } from "../../sim/street/core";
import { scene as S } from "./palette";

const KERB = ROAD_HALF + BAY_DEPTH; // 6.4 m from centre line to kerb
const WALK = 3;
const CELL_W = 3; // one window bay, metres
const CELL_H = 3.3; // one floor, metres
const CELLS = 4; // the facade texture holds 4×4 window cells, so lit windows vary

export type City = { setNight(night: number): void };

export function buildCity(scene: THREE.Scene, x0: number, x1: number): City {
  const tex = facadeTextures();
  const facades: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const shop: THREE.BufferGeometry[] = [];
  const awnings: THREE.BufferGeometry[] = [];
  const tanks: THREE.BufferGeometry[] = [];
  const trees: { x: number; z: number; s: number }[] = [];
  const parks: THREE.BufferGeometry[] = [];

  // Building rows: [far edge, near edge, open between streets?]
  const rows: { z0: number; z1: number; inner: boolean }[] = [
    { z0: -64, z1: STREET_Z[0] - KERB - WALK, inner: false },
    {
      z0: STREET_Z[0] + KERB + WALK,
      z1: STREET_Z[1] - KERB - WALK,
      inner: true,
    },
    {
      z0: STREET_Z[1] + KERB + WALK,
      z1: STREET_Z[2] - KERB - WALK,
      inner: true,
    },
    { z0: STREET_Z[2] + KERB + WALK, z1: 64, inner: false },
  ];
  const blocks: [number, number][] = [
    [x0 - 24, -CROSS_X - 7.5],
    [-CROSS_X + 7.5, CROSS_X - 7.5],
    [CROSS_X + 7.5, x1 + 24],
  ];
  let seed = 3;
  for (const row of rows) {
    // Which faces look onto a parking street and get shop fronts.
    const fronts: (-1 | 1)[] = row.inner
      ? [-1, 1]
      : row.z0 === -64
        ? [1]
        : [-1];
    for (const [a, b] of blocks) {
      const centre = a === -CROSS_X + 7.5;
      let x = a;
      while (x < b - 3) {
        const w = Math.min(b - x, 6 + noise(11, seed++) * 6);
        const mid = x + w / 2;
        x += w;
        // The gaps the radio model leaves open: mid-block lane and block ends.
        if (row.inner && centre && (Math.abs(mid) < 4 || Math.abs(mid) > 33)) {
          parks.push(
            flat(w, row.z1 - row.z0, mid, 0.02, (row.z0 + row.z1) / 2),
          );
          if (noise(12, seed) > 0.25)
            trees.push({ x: mid, z: (row.z0 + row.z1) / 2, s: 1.1 });
          continue;
        }
        const deep = row.z1 - row.z0;
        const d = row.inner
          ? deep - 0.4
          : Math.min(deep, 10 + noise(13, seed) * 8);
        const z = row.inner
          ? (row.z0 + row.z1) / 2
          : fronts[0] === 1
            ? row.z1 - d / 2
            : row.z0 + d / 2;
        const floors = row.inner
          ? 2 + Math.floor(noise(14, seed) * 2.2)
          : 2 + Math.floor(noise(14, seed) * 4.5);
        const h = floors * CELL_H;
        const bw = w - 0.6;
        const tint = S.facade[Math.floor(noise(15, seed) * S.facade.length)];
        facades.push(building(bw, h, d, mid, z, tint, seed));
        // Parapet and roof slab.
        roofs.push(
          paint(
            box(bw + 0.3, 0.45, d + 0.3, mid, h, z),
            S.roof[seed % S.roof.length],
          ),
        );
        // One or two black water tanks, and a stair head, on most roofs.
        const tanksHere = noise(16, seed) > 0.25 ? 1 + (seed % 2) : 0;
        for (let k = 0; k < tanksHere; k++)
          tanks.push(
            new THREE.CylinderGeometry(0.75, 0.75, 1.3, 12)
              .translate(
                mid + (k ? 1 : -1) * Math.min(bw / 4, 2),
                h + 0.45 + 0.65 + 0.4,
                z + (noise(17, seed + k) - 0.5) * (d - 3),
              )
              .toNonIndexed(),
          );
        if (noise(18, seed) > 0.4)
          roofs.push(
            paint(
              box(2.2, 2.2, 2.4, mid - bw / 4, h + 0.45, z - d / 5),
              S.facade[5],
            ),
          );
        // Shop fronts and awnings on every face that looks onto a parking street.
        for (const f of fronts) {
          const face = z + (f * d) / 2;
          shop.push(box(bw - 0.9, 2.5, 0.12, mid, 0.15, face + f * 0.06));
          awnings.push(
            paint(
              awning(bw - 1.2, mid, face, f),
              S.awning[Math.floor(noise(19, seed + f) * S.awning.length)],
            ),
          );
        }
      }
    }
  }

  // Street trees on the north pavement of each street: there they never stand
  // between the default camera and a parking bay.
  for (const z0 of STREET_Z)
    for (let x = -38.5; x <= 38.5; x += 11)
      trees.push({ x, z: z0 - KERB - 1.2, s: 0.75 + 0.2 * noise(20, x + z0) });
  // Parks beyond the outer rows, cut by the cross roads.
  for (const [a, b] of [
    [-170, -64],
    [64, 170],
  ]) {
    parks.push(flat(400, b - a, 0, 0.01, (a + b) / 2));
    for (let i = 0; i < 60; i++) {
      const x = -150 + noise(21, i + a) * 300;
      const z = a + 4 + noise(22, i + a) * (b - a - 8);
      if (Math.abs(Math.abs(x) - CROSS_X) > 9)
        trees.push({ x, z, s: 0.9 + 0.5 * noise(23, i) });
    }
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
    scene.add(mesh);
    return mesh;
  };
  const windows = new THREE.MeshStandardMaterial({
    map: tex.day,
    vertexColors: true,
    roughness: 0.85,
    emissive: new THREE.Color("#ffcf8a"),
    emissiveMap: tex.lit,
    emissiveIntensity: 0,
  });
  add(facades, windows);
  add(
    roofs,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  );
  add(tanks, new THREE.MeshStandardMaterial({ color: S.tank, roughness: 0.6 }));
  const shopMat = new THREE.MeshStandardMaterial({
    color: S.shopGlass,
    roughness: 0.25,
    metalness: 0.3,
    emissive: new THREE.Color("#ffd7a0"),
    emissiveIntensity: 0,
  });
  add(shop, shopMat, false);
  add(
    awnings,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
  );
  add(
    parks,
    new THREE.MeshStandardMaterial({ color: S.grass, roughness: 1 }),
    false,
  );

  // Trees: trunk and a two-ball canopy, instanced, each a slightly different green.
  const treeMesh = new THREE.InstancedMesh(
    mergeGeometries([
      new THREE.CylinderGeometry(0.16, 0.22, 2.4, 6)
        .translate(0, 1.2, 0)
        .toNonIndexed(),
    ]),
    new THREE.MeshStandardMaterial({ color: S.trunk, roughness: 1 }),
    trees.length,
  );
  const crown = new THREE.InstancedMesh(
    mergeGeometries([
      new THREE.IcosahedronGeometry(1.6, 1).translate(0, 3.5, 0).toNonIndexed(),
      new THREE.IcosahedronGeometry(1.1, 1)
        .translate(0.5, 4.6, 0.3)
        .toNonIndexed(),
    ]),
    new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }),
    trees.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  trees.forEach((t, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), noise(24, i) * 6.28);
    m.compose(
      new THREE.Vector3(t.x, 0, t.z),
      q,
      new THREE.Vector3(t.s, t.s, t.s),
    );
    treeMesh.setMatrixAt(i, m);
    crown.setMatrixAt(i, m);
    crown.setColorAt(i, S.leaf[i % S.leaf.length]);
  });
  treeMesh.castShadow = crown.castShadow = true;
  scene.add(treeMesh, crown);

  // Street lamps on the south pavements, lit at night.
  const lamps: THREE.BufferGeometry[] = [];
  const heads: THREE.BufferGeometry[] = [];
  for (const z0 of STREET_Z)
    for (const x of [-33, -11, 11, 33]) {
      const z = z0 + KERB + 0.5;
      lamps.push(
        new THREE.CylinderGeometry(0.08, 0.11, 5, 6)
          .translate(x, 2.5, z)
          .toNonIndexed(),
        box(0.1, 0.1, 1.4, x, 4.9, z - 0.6),
      );
      heads.push(box(0.5, 0.14, 0.32, x, 4.8, z - 1.2));
    }
  add(
    lamps,
    new THREE.MeshStandardMaterial({
      color: S.pole,
      roughness: 0.5,
      metalness: 0.4,
    }),
  );
  const headMat = new THREE.MeshBasicMaterial({ color: "#fff1d0" });
  add(heads, headMat, false);

  return {
    setNight(night) {
      windows.emissiveIntensity = 1.6 * night;
      shopMat.emissiveIntensity = 0.15 + 0.9 * night;
      headMat.color.set("#9a9a94").lerp(new THREE.Color("#ffe2a8"), night);
    },
  };
}

// ---------- geometry helpers ----------

function flat(w: number, d: number, x: number, y: number, z: number) {
  return new THREE.PlaneGeometry(w, d)
    .rotateX(-Math.PI / 2)
    .translate(x, y, z)
    .toNonIndexed();
}
function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new THREE.BoxGeometry(w, h, d)
    .translate(x, y + h / 2, z)
    .toNonIndexed();
}
function paint(g: THREE.BufferGeometry, c: THREE.Color) {
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  if (!g.getAttribute("uv"))
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

/** A building box whose walls repeat the window texture once per bay and floor. */
function building(
  w: number,
  h: number,
  d: number,
  x: number,
  z: number,
  tint: THREE.Color,
  seed: number,
) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, h / 2, z);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  // Start each building on a different column of the texture, so lit windows differ.
  const shift = Math.floor(noise(25, seed) * CELLS);
  // BoxGeometry faces, 4 vertices each: +x, -x, +y, -y, +z, -z.
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f === 2 || f === 3) {
        uv.setXY(i, 0.02, 0.02); // roof and floor: a plain patch of wall
        continue;
      }
      const span = f < 2 ? d : w;
      const across = Math.max(1, Math.round(span / CELL_W));
      uv.setXY(
        i,
        (uv.getX(i) * across + shift) / CELLS,
        (uv.getY(i) * h) / CELL_H / CELLS,
      );
    }
  return paint(g.toNonIndexed(), tint);
}

/** A shop awning on face `f` (+1 faces +z), sloping down and out over the pavement. */
function awning(w: number, x: number, face: number, f: -1 | 1) {
  const g = new THREE.BoxGeometry(w, 0.1, 1.4);
  g.rotateX(f * 0.32);
  g.translate(x, 3.05, face + f * 0.68);
  return g.toNonIndexed();
}

function facadeTextures() {
  const px = 64;
  const n = CELLS * px;
  const make = (lit: boolean) => {
    const c = document.createElement("canvas");
    c.width = c.height = n;
    const g = c.getContext("2d")!;
    g.fillStyle = lit ? "#000" : "#fff";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < CELLS; i++)
      for (let j = 0; j < CELLS; j++) {
        const x = i * px,
          y = j * px;
        if (lit) {
          // About half the windows are lit at night, a different set per cell.
          if (noise(26, i * 7 + j) > 0.45) {
            g.fillStyle = noise(27, i + j * 5) > 0.5 ? "#ffd59a" : "#fff0c8";
            g.fillRect(x + 15, y + 17, 34, 28);
          }
        } else {
          g.fillStyle = "#dedad0"; // frame and sill
          g.fillRect(x + 12, y + 14, 40, 34);
          g.fillStyle = "#4b5b69"; // glass
          g.fillRect(x + 15, y + 17, 34, 28);
          g.fillStyle = "#8193a4"; // sky reflected in the upper pane
          g.fillRect(x + 15, y + 17, 34, 9);
        }
      }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { day: make(false), lit: make(true) };
}
