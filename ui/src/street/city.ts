// The district around the parking streets: blocks of buildings with windows,
// shop fronts, signboards, balconies, cornices and tiled, flat or garden
// roofs; glass towers on the skyline; park squares with fountains and benches;
// street trees. Lamps, lights and signs are in props.ts. Pure scenery: the simulation never reads any of it.
//
// Between two parking streets the buildings stand only where the radio model
// has walls (mesh.ts): the mid-block lane and both block ends stay open.
// Buildings near the default camera stay low so every kerb remains visible;
// the skyline rises towards the back.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { STREET_Z } from "../../sim/street/mesh";
import { noise } from "../../sim/core";
import { scene as S } from "./palette";
import {
  CROSS,
  CROSS_HALF,
  KERB,
  REACH,
  RING,
  RING_HALF,
  SIDE,
  WALK,
  pieces,
} from "./roads";

const CELL_W = 3; // one window bay, metres
const CELL_H = 3.3; // one floor, metres
const CELLS = 4; // the facade texture holds 4×4 window cells, so lit windows vary
const LOT = 0.5; // gap left between a building and the pavement

export type City = { setNight(night: number): void };

type Row = {
  z0: number;
  z1: number;
  between: boolean; // between two parking streets: the radio gaps apply
  floors: [number, number]; // min floors, extra floors at random
  park: (x0: number, x1: number) => boolean; // which blocks of this row are parks
  towers?: boolean; // a few glass towers here, on the skyline at the back
};

export function buildCity(scene: THREE.Scene): City {
  const tex = facadeTextures();
  const facades: THREE.BufferGeometry[] = [];
  const glassFacades: THREE.BufferGeometry[] = [];
  const boards: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const tiles: THREE.BufferGeometry[] = [];
  const shop: THREE.BufferGeometry[] = [];
  const awnings: THREE.BufferGeometry[] = [];
  const tanks: THREE.BufferGeometry[] = [];
  const grass: THREE.BufferGeometry[] = [];
  const paths: THREE.BufferGeometry[] = [];
  const water: THREE.BufferGeometry[] = [];
  const trees: { x: number; z: number; s: number }[] = [];

  // Edges of the strips between east-west roads (street pavement or ring pavement).
  const north = (z: number) =>
    z - (STREET_Z.includes(z) ? KERB + WALK : RING_HALF + SIDE) - LOT;
  const south = (z: number) =>
    z + (STREET_Z.includes(z) ? KERB + WALK : RING_HALF + SIDE) + LOT;
  const centre = (x0: number, x1: number) => x0 < 0 && x1 > 0;
  const never = () => false;
  const rows: Row[] = [
    {
      z0: -200,
      z1: north(-118),
      between: false,
      floors: [4, 7],
      park: (a) => noise(30, a) > 0.6,
      towers: true,
    },
    {
      z0: south(-118),
      z1: north(-72),
      between: false,
      floors: [3, 6],
      park: centre,
    },
    {
      z0: south(-72),
      z1: north(STREET_Z[0]),
      between: false,
      floors: [2, 4],
      park: never,
    },
    {
      z0: south(STREET_Z[0]),
      z1: north(STREET_Z[1]),
      between: true,
      floors: [2, 2],
      park: never,
    },
    {
      z0: south(STREET_Z[1]),
      z1: north(STREET_Z[2]),
      between: true,
      floors: [2, 2],
      park: never,
    },
    {
      z0: south(STREET_Z[2]),
      z1: north(72),
      between: false,
      floors: [2, 3],
      park: never,
    },
    {
      z0: south(72),
      z1: north(118),
      between: false,
      floors: [2, 2],
      park: centre,
    },
    {
      z0: south(118),
      z1: 200,
      between: false,
      floors: [2, 3],
      park: (a) => noise(31, a) > 0.5,
    },
  ];
  const blocks = pieces(
    -REACH + 30,
    REACH - 30,
    CROSS.map((x) => [x, CROSS_HALF + SIDE + LOT] as [number, number]),
  );

  let seed = 3;
  for (const row of rows)
    for (const [a, b] of blocks) {
      if (row.park(a, b)) {
        parkSquare(a, b, row.z0, row.z1);
        continue;
      }
      const inRadio = row.between && centre(a, b);
      let x = a;
      while (x < b - 3) {
        const w = Math.min(b - x, 6 + noise(11, seed++) * 7);
        const mid = x + w / 2;
        x += w;
        // The gaps the radio model leaves open: mid-block lane and block ends.
        if (inRadio && (Math.abs(mid) < 4 || Math.abs(mid) > 33)) {
          grass.push(
            flat(w, row.z1 - row.z0, mid, 0.02, (row.z0 + row.z1) / 2),
          );
          if (noise(12, seed) > 0.25)
            trees.push({ x: mid, z: (row.z0 + row.z1) / 2, s: 1.1 });
          continue;
        }
        const deep = row.z1 - row.z0;
        // Deep strips get two buildings back to back, each facing its own road.
        const halves: [number, number, -1 | 0 | 1][] =
          deep > 20
            ? [
                [row.z0, row.z0 + deep / 2 - 0.3, -1],
                [row.z0 + deep / 2 + 0.3, row.z1, 1],
              ]
            : [[row.z0, row.z1, 0]];
        for (const [z0, z1, face] of halves) {
          seed++;
          const d = z1 - z0;
          const z = (z0 + z1) / 2;
          const fronts: (-1 | 1)[] = face ? [face] : [-1, 1];
          const floors =
            row.towers && noise(37, seed) > 0.8
              ? 10 + Math.floor(noise(38, seed) * 7)
              : row.floors[0] +
                Math.floor(noise(14, seed) * (row.floors[1] + 0.99));
          house(w - 0.6, floors, d, mid, z, fronts, seed, row.between);
        }
      }
    }

  /** One building: walls, plinth, cornice, roof, and shop fronts on its road faces. */
  function house(
    bw: number,
    floors: number,
    d: number,
    x: number,
    z: number,
    fronts: (-1 | 1)[],
    seed: number,
    low: boolean,
  ) {
    const h = floors * CELL_H;
    const tower = floors >= 10;
    const tint = tower
      ? S.glassTint[seed % S.glassTint.length]
      : S.facade[Math.floor(noise(15, seed) * S.facade.length)];
    (tower ? glassFacades : facades).push(building(bw, h, d, x, z, tint, seed));
    // Balconies with railings on about half the mid-rise fronts, one per window.
    if (!low && !tower && floors >= 3 && noise(35, seed) > 0.45)
      for (const f of fronts) {
        const cells = Math.max(1, Math.round(bw / CELL_W));
        const cw = bw / cells;
        for (let k = 1; k < floors; k++)
          for (let c = 0; c < cells; c++) {
            const bx = x - bw / 2 + (c + 0.5) * cw;
            const face = z + (f * d) / 2;
            roofs.push(
              paint(
                box(cw * 0.78, 0.12, 0.9, bx, k * CELL_H, face + f * 0.45),
                S.trim,
              ),
              paint(
                box(
                  cw * 0.78,
                  0.85,
                  0.05,
                  bx,
                  k * CELL_H + 0.12,
                  face + f * 0.88,
                ),
                S.rail,
              ),
            );
          }
      }
    roofs.push(paint(box(bw + 0.12, 0.5, d + 0.12, x, 0, z), S.plinth));
    roofs.push(paint(box(bw + 0.5, 0.35, d + 0.5, x, h - 0.35, z), S.trim));
    // A pitched tile roof on about a third of the buildings, never on the low
    // blocks between parking streets, where it would hide the bays behind.
    if (!low && !tower && noise(28, seed) < 0.35) {
      const rh = Math.min(bw, d) * 0.32;
      tiles.push(
        paint(
          new THREE.ConeGeometry(Math.SQRT1_2, rh, 4)
            .rotateY(Math.PI / 4)
            .scale(bw + 0.6, 1, d + 0.6)
            .translate(x, h + rh / 2, z)
            .toNonIndexed(),
          S.tiles[Math.floor(noise(29, seed) * S.tiles.length)],
        ),
      );
    } else {
      roofs.push(
        paint(
          box(bw - 0.2, 0.25, d - 0.2, x, h, z),
          S.roof[seed % S.roof.length],
        ),
      );
      // Some flat roofs are gardens; most others carry one or two black water
      // tanks and a stair head.
      const garden = !tower && noise(36, seed) > 0.72;
      if (garden)
        roofs.push(
          paint(box(bw - 1.6, 0.35, d - 1.6, x, h + 0.25, z), S.grassDark),
        );
      if (tower)
        roofs.push(
          paint(box(bw * 0.5, 2.6, d * 0.5, x, h + 0.25, z), S.trim),
          paint(
            new THREE.CylinderGeometry(0.06, 0.08, 6, 6)
              .translate(x + bw / 5, h + 3, z)
              .toNonIndexed(),
            S.pole,
          ),
        );
      const n = !garden && noise(16, seed) > 0.25 ? 1 + (seed % 2) : 0;
      for (let k = 0; k < n; k++)
        tanks.push(
          new THREE.CylinderGeometry(0.75, 0.75, 1.3, 12)
            .translate(
              x + (k ? 1 : -1) * Math.min(bw / 4, 2),
              h + 0.25 + 0.65 + 0.4,
              z + (noise(17, seed + k) - 0.5) * (d - 3),
            )
            .toNonIndexed(),
        );
      if (!garden && !tower && noise(18, seed) > 0.4)
        roofs.push(
          paint(box(2.2, 2.2, 2.4, x - bw / 4, h + 0.25, z - d / 5), S.trim),
        );
    }
    for (const f of fronts) {
      const face = z + (f * d) / 2;
      shop.push(box(bw - 0.9, 2.5, 0.12, x, 0.5, face + f * 0.06));
      // The shop's signboard, above the awning and below the first-floor windows.
      boards.push(
        paint(
          box(bw - 1.6, 0.5, 0.1, x, 3.45, face + f * 0.07),
          S.awning[Math.floor(noise(39, seed + 2 * f) * S.awning.length)],
        ),
      );
      awnings.push(
        paint(
          awning(bw - 1.2, x, face, f),
          S.awning[Math.floor(noise(19, seed + f) * S.awning.length)],
        ),
      );
    }
  }

  /** A green square: lawn, crossing paths, a fountain, and trees round the edge. */
  function parkSquare(a: number, b: number, z0: number, z1: number) {
    const cx = (a + b) / 2,
      cz = (z0 + z1) / 2,
      w = b - a,
      d = z1 - z0;
    grass.push(flat(w, d, cx, 0.02, cz));
    paths.push(flat(w, 2.2, cx, 0.03, cz), flat(2.2, d, cx, 0.03, cz));
    if (w > 30 && d > 20) {
      roofs.push(
        paint(
          new THREE.CylinderGeometry(4.2, 4.4, 0.6, 32)
            .translate(cx, 0.3, cz)
            .toNonIndexed(),
          S.trim,
        ),
      );
      water.push(
        new THREE.CylinderGeometry(3.8, 3.8, 0.1, 32)
          .translate(cx, 0.62, cz)
          .toNonIndexed(),
      );
      roofs.push(
        paint(
          new THREE.CylinderGeometry(0.4, 0.6, 1.8, 12)
            .translate(cx, 0.9, cz)
            .toNonIndexed(),
          S.trim,
        ),
      );
    }
    // Benches facing the paths, either side of the centre.
    for (const s of [-1, 1])
      for (const o of [6, 12])
        if (o < w / 2 - 3)
          roofs.push(
            paint(box(1.8, 0.45, 0.55, cx + s * o, 0, cz + 1.9), S.wood),
            paint(box(1.8, 0.45, 0.55, cx + s * o, 0, cz - 1.9), S.wood),
          );
    for (let x = a + 4; x < b - 3; x += 8)
      for (const z of [z0 + 3, z1 - 3])
        trees.push({ x, z, s: 0.9 + 0.4 * noise(32, x, z) });
    for (let z = z0 + 11; z < z1 - 9; z += 8)
      for (const x of [a + 3, b - 3])
        trees.push({ x, z, s: 0.9 + 0.4 * noise(33, x, z) });
  }

  // Street trees on the north pavement of each parking street (never between
  // the default camera and a bay) and along both sides of the ring roads.
  const clear = (x: number) =>
    CROSS.every((c) => Math.abs(x - c) > CROSS_HALF + SIDE + 3);
  for (const z0 of STREET_Z)
    for (let x = -REACH + 20; x <= REACH - 20; x += 11)
      if (clear(x) && Math.abs(Math.abs(x) - 46.6) > 3)
        trees.push({
          x,
          z: z0 - KERB - 1.2,
          s: 0.75 + 0.2 * noise(20, x + z0),
        });
  for (const z0 of RING)
    for (let x = -REACH + 25; x <= REACH - 25; x += 13)
      for (const s of [-1, 1])
        if (clear(x))
          trees.push({
            x: x + s * 3,
            z: z0 + s * (RING_HALF + SIDE - 0.8),
            s: 0.7 + 0.2 * noise(34, x),
          });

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
  const towerGlass = new THREE.MeshStandardMaterial({
    map: tex.glass,
    vertexColors: true,
    roughness: 0.2,
    metalness: 0.35,
    emissive: new THREE.Color("#ffe3b0"),
    emissiveMap: tex.lit,
    emissiveIntensity: 0,
  });
  add(glassFacades, towerGlass);
  add(
    boards,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    false,
  );
  add(
    roofs,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  );
  add(
    tiles,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      flatShading: true,
    }),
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
    grass,
    new THREE.MeshStandardMaterial({ color: S.grass, roughness: 1 }),
    false,
  );
  add(
    paths,
    new THREE.MeshStandardMaterial({ color: S.path, roughness: 1 }),
    false,
  );
  add(
    water,
    new THREE.MeshStandardMaterial({
      color: S.water,
      roughness: 0.15,
      metalness: 0.2,
    }),
    false,
  );

  // Trees: trunk and a two-ball canopy, instanced, each a slightly different green.
  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.22, 2.4, 6).translate(0, 1.2, 0),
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
  const up = new THREE.Vector3(0, 1, 0);
  trees.forEach((t, i) => {
    q.setFromAxisAngle(up, noise(24, i) * 6.28);
    m.compose(
      new THREE.Vector3(t.x, 0, t.z),
      q,
      new THREE.Vector3(t.s, t.s, t.s),
    );
    trunk.setMatrixAt(i, m);
    crown.setMatrixAt(i, m);
    crown.setColorAt(i, S.leaf[i % S.leaf.length]);
  });
  trunk.castShadow = crown.castShadow = true;
  scene.add(trunk, crown);

  return {
    setNight(night) {
      windows.emissiveIntensity = 1.6 * night;
      towerGlass.emissiveIntensity = 1.3 * night;
      shopMat.emissiveIntensity = 0.15 + 0.9 * night;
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
  const make = (lit: boolean, glass = false) => {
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
        } else if (glass) {
          // Curtain wall: glass from floor to ceiling, thin mullions between.
          g.fillStyle = "#e8eef2";
          g.fillRect(x, y, px, px);
          g.fillStyle = "#6f8ea6";
          g.fillRect(x + 3, y + 4, px - 6, px - 8);
          g.fillStyle = "#a9c2d4"; // sky reflection
          g.fillRect(x + 3, y + 4, px - 6, 14);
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
  return { day: make(false), lit: make(true), glass: make(false, true) };
}
