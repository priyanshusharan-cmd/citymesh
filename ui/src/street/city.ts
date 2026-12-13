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
  ringHalf,
  DRIVES,
  DRIVE_Z,
  SIDE,
  WALK,
  pieces,
} from "./roads";

const CELL_W = 3; // one window bay, metres
const CELL_H = 3.3; // one floor, metres
const CELLS = 4; // the facade texture holds 4×4 window cells, so lit windows vary
const LOT = 0.5; // gap left between a building and the pavement

export type City = { setNight(night: number, time: number): void };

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
  const trees: { x: number; z: number; s: number; palm?: boolean }[] = [];
  const bushes: { x: number; z: number; s: number }[] = [];
  const flowers: { x: number; z: number; c: number }[] = [];

  // Edges of the strips between east-west roads (street pavement or ring pavement).
  const north = (z: number) =>
    z - (STREET_Z.includes(z) ? KERB + WALK : ringHalf(z) + SIDE) - LOT;
  const south = (z: number) =>
    z + (STREET_Z.includes(z) ? KERB + WALK : ringHalf(z) + SIDE) + LOT;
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
      z0: south(118), // bungalows with driveways along this side (bungalow())
      z1: 200,
      between: false,
      floors: [2, 3],
      park: never,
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
        if (
          row.z0 === south(DRIVE_Z) &&
          DRIVES.some((d) => Math.abs(mid - d) < 8.6 + w / 2)
        )
          continue;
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
    if (!tower) {
      // Corner pilasters, a shade darker than the wall.
      const edge = tint.clone().multiplyScalar(0.86);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          roofs.push(
            paint(
              box(
                0.42,
                h,
                0.42,
                x + sx * (bw / 2 - 0.12),
                0,
                z + sz * (d / 2 - 0.12),
              ),
              edge,
            ),
          );
      // Split air-conditioner units hung under a few upper windows.
      for (const f of fronts) {
        const cells = Math.max(1, Math.round(bw / CELL_W));
        for (let k = 1; k < floors; k++)
          for (let c = 0; c < cells; c++)
            if (noise(44, seed, k * 13 + c + f) > 0.8)
              roofs.push(
                paint(
                  box(
                    0.8,
                    0.5,
                    0.32,
                    x - bw / 2 + (c + 0.5) * (bw / cells) + 0.4,
                    k * CELL_H + 0.25,
                    z + f * (d / 2 + 0.16),
                  ),
                  S.ac,
                ),
              );
      }
    }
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
      // Solar panels and a satellite dish on some flat roofs.
      if (!garden && !tower && noise(41, seed) > 0.55)
        for (let k = 0; k < Math.min(4, Math.floor(bw / 2.2)); k++)
          roofs.push(
            paint(
              new THREE.BoxGeometry(1.7, 0.06, 1.1)
                .rotateX(-0.3)
                .translate(x - bw / 2 + 1.4 + k * 2, h + 0.75, z + d / 2 - 1.6)
                .toNonIndexed(),
              S.solar,
            ),
            paint(
              box(
                0.08,
                0.5,
                0.08,
                x - bw / 2 + 1.4 + k * 2,
                h + 0.25,
                z + d / 2 - 1.2,
              ),
              S.pole,
            ),
          );
      if (!garden && noise(42, seed) > 0.6)
        roofs.push(
          paint(
            new THREE.CylinderGeometry(0.5, 0.06, 0.22, 14)
              .rotateZ(0.9)
              .translate(x + bw / 2 - 1.2, h + 1.25, z - d / 2 + 1.2)
              .toNonIndexed(),
            S.trim,
          ),
          paint(
            box(0.07, 0.9, 0.07, x + bw / 2 - 1.2, h + 0.25, z - d / 2 + 1.2),
            S.pole,
          ),
        );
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

  // Bungalows on the outer south ring road: compound wall, gate, garden and a
  // driveway the resident's car pulls into (ambient.ts drives it).
  const lot0 = south(DRIVE_Z);
  for (const d of DRIVES) {
    const dx = d + 3; // the driveway, right of the house's centre line
    grass.push(flat(17, 200 - lot0, d, 0.02, (lot0 + 200) / 2));
    paths.push(flat(3.4, 12, dx, 0.04, lot0 + 6)); // paved driveway
    house(9, 2, 8, d - 2, lot0 + 15, [], 700 + d, false);
    // Compound wall with the gate gap at the driveway.
    const wall = new THREE.Color("#e9e2d3");
    for (const [a1, b1] of [
      [d - 8, dx - 1.8],
      [dx + 1.8, d + 8],
    ])
      roofs.push(
        paint(box(b1 - a1, 1.1, 0.25, (a1 + b1) / 2, 0, lot0 + 0.2), wall),
      );
    for (const sx of [-1, 1]) {
      roofs.push(paint(box(0.25, 1.1, 22, d + sx * 8, 0, lot0 + 11), wall));
      roofs.push(
        paint(box(0.45, 1.5, 0.45, dx + sx * 1.9, 0, lot0 + 0.2), S.trim),
      ); // gate posts
    }
    trees.push({ x: d - 6, z: lot0 + 4, s: 1, palm: true });
    for (let k = 0; k < 4; k++)
      bushes.push({ x: d - 6 + k * 1.6, z: lot0 + 8.5, s: 0.6 });
    for (let k = 0; k < 10; k++)
      flowers.push({ x: d - 6.5 + k * 0.7, z: lot0 + 1.2, c: k + d });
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
    // Flower beds round the fountain, and a playground in one corner.
    for (let k = 0; k < 40; k++) {
      const a2 = (k / 40) * Math.PI * 2;
      const r = 6 + (k % 2) * 0.6;
      if (w > 30 && d > 20)
        flowers.push({
          x: cx + Math.cos(a2) * r,
          z: cz + Math.sin(a2) * r,
          c: k,
        });
    }
    if (w > 30 && d > 24) {
      const px = a + 8,
        pz = z0 + 9;
      const red = new THREE.Color("#d9483b"),
        yellow = new THREE.Color("#f2c230"),
        blue = new THREE.Color("#3a6fb5");
      paths.push(flat(10, 8, px + 2, 0.03, pz)); // sand
      for (const sx of [-1, 1])
        // swing frame
        roofs.push(
          paint(
            new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6)
              .rotateZ(sx * 0.25)
              .translate(px - 1.6, 1.25, pz + sx * 1.4)
              .toNonIndexed(),
            blue,
          ),
          paint(
            new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6)
              .rotateZ(sx * 0.25)
              .translate(px + 1.6, 1.25, pz + sx * 1.4)
              .toNonIndexed(),
            blue,
          ),
        );
      roofs.push(paint(box(3.4, 0.1, 0.1, px, 2.45, pz), blue));
      for (const sx of [-0.7, 0.7])
        roofs.push(paint(box(0.5, 0.06, 0.3, px + sx, 0.55, pz), red));
      // Slide: ladder, platform and chute.
      roofs.push(
        paint(box(1.2, 0.12, 1.2, px + 5, 1.6, pz), yellow),
        paint(box(0.1, 1.6, 1.0, px + 5.6, 0, pz), red),
        paint(
          new THREE.BoxGeometry(3, 0.08, 0.8)
            .rotateZ(-0.5)
            .translate(px + 3.3, 0.9, pz)
            .toNonIndexed(),
          red,
        ),
      );
    }
    // Bushes along the paths.
    for (let x = a + 6; x < b - 6; x += 5)
      for (const z of [cz - 2.2, cz + 2.2])
        if (Math.abs(x - cx) > 8)
          bushes.push({ x, z, s: 0.7 + 0.4 * noise(45, x, z) });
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
        trees.push({
          x,
          z,
          s: 0.9 + 0.4 * noise(32, x, z),
          palm: noise(46, x, z) > 0.72,
        });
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
            z: z0 + s * (ringHalf(z0) + SIDE - 0.8),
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
  const windowTime = { value: 0 };
  const animateWindows = (material: THREE.MeshStandardMaterial) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.windowTime = windowTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float facadeSeed;\nvarying float vFacadeSeed;",
        )
        .replace(
          "#include <uv_vertex>",
          "#include <uv_vertex>\nvFacadeSeed = facadeSeed;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
        uniform float windowTime;
        varying float vFacadeSeed;
        float windowHash(vec2 key) {
          return fract(sin(dot(key, vec2(12.9898, 78.233))) * 43758.5453);
        }`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
        #ifdef USE_EMISSIVEMAP
          vec2 cell = floor(vEmissiveMapUv * ${CELLS}.0);
          vec2 key = cell + vec2(vFacadeSeed * 3.0, vFacadeSeed * 7.0);
          if (windowHash(key) < 0.18) {
            float phase = windowHash(key.yx + 13.0);
            float interval = 8.0 + 18.0 * phase;
            float tick = floor(windowTime / interval + phase);
            totalEmissiveRadiance *= step(0.35, windowHash(key + vec2(7.0, tick + 5.0)));
          }
        #endif`,
        );
    };
  };
  const windows = new THREE.MeshStandardMaterial({
    map: tex.day,
    vertexColors: true,
    roughness: 1,
    roughnessMap: tex.rough,
    metalness: 0.05,
    bumpMap: tex.bump,
    bumpScale: 4,
    emissive: new THREE.Color("#ffcf8a"),
    emissiveMap: tex.lit,
    emissiveIntensity: 0,
  });
  animateWindows(windows);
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
  animateWindows(towerGlass);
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

  // Trees: a trunk and a lumpy, leaf-textured canopy, each a slightly different
  // green; palms in parks and gardens; bushes and flower beds. All instanced.
  const leafTex = leafTexture();
  const broad = trees.filter((t) => !t.palm);
  const palms = trees.filter((t) => t.palm);
  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.24, 2.6, 7).translate(0, 1.3, 0),
    new THREE.MeshStandardMaterial({
      color: S.trunk,
      roughness: 1,
      map: barkTexture(),
    }),
    broad.length,
  );
  const crown = new THREE.InstancedMesh(
    mergeGeometries([
      lumpy(1.6, 1).translate(0, 3.6, 0),
      lumpy(1.15, 2).translate(0.7, 4.6, 0.3),
      lumpy(1.0, 3).translate(-0.6, 4.3, -0.4),
    ]),
    new THREE.MeshStandardMaterial({
      roughness: 0.95,
      flatShading: true,
      map: leafTex,
    }),
    broad.length,
  );
  const palmTrunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.2, 6.4, 7, 4).translate(0, 3.2, 0),
    new THREE.MeshStandardMaterial({
      color: "#8a7458",
      roughness: 1,
      map: barkTexture(),
    }),
    palms.length,
  );
  const fronds: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++)
    fronds.push(
      new THREE.ConeGeometry(0.42, 3, 4)
        .scale(1, 1, 0.25)
        .rotateZ(-Math.PI / 2 - 0.5)
        .translate(1.3, -0.5, 0)
        .rotateY((k / 8) * Math.PI * 2)
        .translate(0, 6.4, 0)
        .toNonIndexed(),
    );
  const palmTop = new THREE.InstancedMesh(
    mergeGeometries(fronds),
    new THREE.MeshStandardMaterial({
      color: "#5f8f3e",
      roughness: 0.9,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
    palms.length,
  );
  const bushMesh = new THREE.InstancedMesh(
    lumpy(0.7, 5).translate(0, 0.45, 0),
    new THREE.MeshStandardMaterial({
      roughness: 1,
      flatShading: true,
      map: leafTex,
    }),
    bushes.length,
  );
  const flowerMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.2, 0).translate(0, 0.22, 0),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }),
    flowers.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const place = (
    mesh: THREE.InstancedMesh,
    i: number,
    x: number,
    z: number,
    sc: number,
    spin: number,
  ) => {
    q.setFromAxisAngle(up, spin);
    mesh.setMatrixAt(
      i,
      m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(sc, sc, sc)),
    );
  };
  broad.forEach((t, i) => {
    place(trunk, i, t.x, t.z, t.s, noise(24, i) * 6.28);
    place(crown, i, t.x, t.z, t.s, noise(24, i) * 6.28);
    crown.setColorAt(i, S.leaf[i % S.leaf.length]);
  });
  palms.forEach((t, i) => {
    place(palmTrunk, i, t.x, t.z, t.s, noise(47, i) * 6.28);
    place(palmTop, i, t.x, t.z, t.s, noise(47, i) * 6.28);
  });
  bushes.forEach((b, i) => {
    place(bushMesh, i, b.x, b.z, b.s, noise(48, i) * 6.28);
    bushMesh.setColorAt(i, S.leaf[(i + 1) % S.leaf.length]);
  });
  flowers.forEach((f, i) => {
    place(flowerMesh, i, f.x, f.z, 1, 0);
    flowerMesh.setColorAt(
      i,
      S.flowers[Math.floor(noise(49, f.c) * S.flowers.length)],
    );
  });
  for (const mesh of [trunk, crown, palmTrunk, palmTop, bushMesh]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  scene.add(trunk, crown, palmTrunk, palmTop, bushMesh, flowerMesh);

  return {
    setNight(night, time) {
      windowTime.value = time;
      windows.emissiveIntensity = 1.6 * night;
      towerGlass.emissiveIntensity = 1.3 * night;
      shopMat.emissiveIntensity = 0.08 + 0.4 * night;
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
  // Give each wall its own window pattern even when facades share a texture.
  const seeds = new Float32Array(24);
  for (let face = 0; face < 6; face++)
    seeds.fill(seed * 6 + face, face * 4, face * 4 + 4);
  g.setAttribute("facadeSeed", new THREE.BufferAttribute(seeds, 1));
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

// Facade textures, drawn once on canvases: CELLS×CELLS window bays, each one
// floor high. Five maps share one layout:
//   day   - colour: plaster wall (tinted per building), frame, sill, glass
//   lit   - which windows glow at night (about half, a different set per bay)
//   bump  - height: the window sits in a recess, frame and sill stand proud
//   rough - glass is smooth (it catches the sun), the wall is matte
//   glass - curtain wall for the towers
const PX = 128; // pixels per bay
// Window opening inside one bay, in pixels: portrait, like a casement window.
const WIN = { x: 36, y: 22, w: 56, h: 74 };
type Kind = "day" | "lit" | "bump" | "rough" | "glass";

function facadeTextures() {
  const n = CELLS * PX;
  const make = (kind: Kind) => {
    const c = document.createElement("canvas");
    c.width = c.height = n;
    const g = c.getContext("2d")!;
    const rect = (col: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
    };
    for (let i = 0; i < CELLS; i++)
      for (let j = 0; j < CELLS; j++) {
        const x0 = i * PX,
          y0 = j * PX;
        const { x, y, w, h } = { ...WIN, x: x0 + WIN.x, y: y0 + WIN.y };
        // What is behind this window: plain glass, a half curtain or a blind.
        const r = noise(63, i, j);
        const inside = r < 0.55 ? "glass" : r < 0.85 ? "curtain" : "blind";
        const lit = noise(26, i * 7 + j) > 0.45;
        if (kind === "glass") {
          rect("#e9eef2", x0, y0, PX, PX); // spandrel and mullions
          const gr = g.createLinearGradient(0, y0 + 14, 0, y0 + PX);
          gr.addColorStop(0, "#b7cfdf");
          gr.addColorStop(1, "#56758d");
          g.fillStyle = gr;
          g.fillRect(x0 + 4, y0 + 14, PX - 8, PX - 18);
          rect("#d7e0e6", x0 + PX / 2 - 2, y0 + 14, 4, PX - 18);
          continue;
        }
        if (kind === "lit") {
          rect("#000", x0, y0, PX, PX);
          if (!lit) continue;
          const warm = noise(27, i + j * 5) > 0.5 ? "#ffd08a" : "#fff0cf";
          rect(
            inside === "curtain"
              ? "#e9a35c"
              : inside === "blind"
                ? "#f3d6a3"
                : warm,
            x,
            y,
            w,
            h,
          );
          // Mullion and transom stay dark against the light.
          rect("#000", x + w / 2 - 2, y, 4, h);
          rect("#000", x, y + 20, w, 4);
          continue;
        }
        if (kind === "bump") {
          rect("#8c8c8c", x0, y0, PX, PX); // wall
          rect("#9a9a9a", x0, y0, PX, 7); // floor band, slightly proud
          rect("#a8a8a8", x - 6, y - 9, w + 12, 7); // lintel
          rect("#b4b4b4", x - 4, y - 4, w + 8, h + 8); // frame
          rect("#3a3a3a", x, y, w, h); // glass, set back
          rect("#b4b4b4", x + w / 2 - 2, y, 4, h); // mullion
          rect("#b4b4b4", x, y + 20, w, 4); // transom
          rect("#d2d2d2", x - 8, y + h + 4, w + 16, 6); // sill
          continue;
        }
        if (kind === "rough") {
          rect("#e8e8e8", x0, y0, PX, PX);
          rect("#9a9a9a", x - 4, y - 4, w + 8, h + 8); // painted frame
          rect(inside === "glass" ? "#202020" : "#5a5a5a", x, y, w, h);
          continue;
        }
        // ---- day colour ----
        rect("#f4f1ea", x0, y0, PX, PX); // plaster (tinted by the building colour)
        // A little unevenness, so large walls don't look like plastic.
        for (let k = 0; k < 40; k++) {
          g.fillStyle = `rgba(0,0,0,${0.015 + 0.02 * noise(64, i, j, k)})`;
          g.fillRect(
            x0 + noise(65, i, j, k) * PX,
            y0 + noise(66, i, j, k) * PX,
            6,
            6,
          );
        }
        rect("#e3ded3", x0, y0, PX, 6); // floor band
        rect("rgba(0,0,0,0.07)", x0, y0 + 6, PX, 2);
        rect("#ebe6dc", x - 6, y - 9, w + 12, 7); // lintel
        rect("rgba(0,0,0,0.12)", x - 6, y - 2, w + 12, 2);
        rect("#fbfaf6", x - 4, y - 4, w + 8, h + 8); // frame
        // Glass: the sky reflected at the top, darker below.
        const gr = g.createLinearGradient(0, y, 0, y + h);
        gr.addColorStop(0, "#a9c6da");
        gr.addColorStop(0.45, "#6d8aa0");
        gr.addColorStop(1, "#3c5163");
        g.fillStyle = gr;
        g.fillRect(x, y, w, h);
        if (inside === "curtain") {
          const cc = ["#e2cfac", "#d3aea6", "#b8c4d2", "#c9d3b4"][
            Math.floor(noise(67, i, j) * 4)
          ];
          rect(cc, x, y + h * 0.42, w, h * 0.58);
          for (let f = 1; f < 6; f++)
            rect(
              "rgba(0,0,0,0.08)",
              x + (f * w) / 6,
              y + h * 0.42,
              2,
              h * 0.58,
            );
        } else if (inside === "blind") {
          rect("#dccfb6", x, y, w, h);
          for (let f = 0; f < h; f += 6)
            rect("rgba(0,0,0,0.09)", x, y + f, w, 2);
        }
        // The recess: shadow along the top and left inside edges.
        rect("rgba(0,0,0,0.28)", x, y, w, 5);
        rect("rgba(0,0,0,0.18)", x, y, 4, h);
        rect("#fbfaf6", x + w / 2 - 2, y, 4, h); // mullion
        rect("#fbfaf6", x, y + 20, w, 4); // transom
        rect("rgba(255,255,255,0.35)", x + 6, y + 26, 3, h - 32); // a glint on the glass
        rect("#fdfcf8", x - 8, y + h + 4, w + 16, 6); // sill
        rect("rgba(0,0,0,0.16)", x - 8, y + h + 10, w + 16, 4); // its shadow
      }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (kind === "day" || kind === "lit" || kind === "glass")
      t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return {
    day: make("day"),
    lit: make("lit"),
    bump: make("bump"),
    rough: make("rough"),
    glass: make("glass"),
  };
}

/** An icosphere with its surface pushed in and out, so a canopy reads as clumps of leaves. */
function lumpy(r: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const p = g.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Keyed on the rounded position, so vertices shared by faces move together.
    const k = noise(
      seed + 93,
      Math.round(v.x * 40),
      Math.round(v.y * 40),
      Math.round(v.z * 40),
    );
    v.multiplyScalar(0.84 + 0.3 * k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Leaves: a light canvas speckled with darker and brighter blobs; the instance colour tints it. */
function leafTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e4e4e4";
  g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 260; k++) {
    const dark = noise(94, k) > 0.45;
    g.fillStyle = dark ? "rgba(40,60,30,0.35)" : "rgba(255,255,230,0.45)";
    g.beginPath();
    g.ellipse(
      noise(95, k) * 128,
      noise(96, k) * 128,
      2 + noise(97, k) * 5,
      1.5 + noise(98, k) * 3,
      noise(99, k) * 3,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bark: vertical streaks. */
function barkTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#d8d2c8";
  g.fillRect(0, 0, 64, 64);
  for (let k = 0; k < 40; k++) {
    g.fillStyle = `rgba(40,25,15,${0.15 + 0.25 * noise(100, k)})`;
    g.fillRect(noise(101, k) * 64, 0, 1 + noise(102, k) * 2, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
