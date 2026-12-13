import * as T from "three";
import { noise } from "../../sim/model";

type Box = [number, number, number, number, number, number, number];
// The sensor district's streets stay exactly where the water sensors expect
// them; more city blocks carry on around it so the district sits inside a
// whole city, as StreetMesh's does.
const ring = (inner: number[], step: number, reach: number) => {
  const out: number[] = [];
  for (let v = inner.at(-1)! + step; v <= reach; v += step) out.push(v);
  return [...out.map((v) => -v).reverse(), ...inner, ...out];
};
const eastWest = ring([-35, -25, -17, -10, -5, 0, 5, 10, 17, 25, 35], 10, 105);
const northSouth = ring([-47, -33, -19, -9, -1, 9, 19, 33, 47], 14, 145);
const roadWidth = 1.65;
const crossWidth = 1.45;
const pavement = 0.35;
const width = 2 * northSouth.at(-1)! + 12;
const depth = 2 * eastWest.at(-1)! + 12;

export function district(scene: T.Scene) {
  const solids: Box[] = [];
  const paint: Box[] = [];
  const windows: Box[] = [];
  const crowns: Box[] = [];
  const box = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    bottom = 0,
  ) => solids.push([x, bottom + h / 2, z, w, h, d, color]);
  const line = (x: number, z: number, w: number, d: number, color: number) =>
    paint.push([x, 0.018, z, w, 0.006, d, color]);

  const tree = (x: number, z: number, size: number) => {
    box(x, z, 0.065, size * 0.8, 0.065, 0x32443e, 0.065);
    crowns.push([
      x,
      0.065 + size,
      z,
      size * 0.48,
      size * 0.58,
      size * 0.45,
      0x246354,
    ]);
  };

  function building(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    seed: number,
  ) {
    const floor = 0.34;
    const base = 0.075;
    box(x, z, w, h, d, color, base);
    box(x, z, w + 0.065, 0.055, d + 0.065, 0x42677a, base + h);
    box(
      x - w * 0.18,
      z + d * 0.13,
      w * 0.32,
      0.13,
      d * 0.24,
      0x264556,
      base + h + 0.055,
    );
    for (
      let y = base + 0.33, level = 0;
      y < base + h - 0.11;
      y += floor, level++
    ) {
      for (const side of [-1, 1])
        for (let bay = -1; bay <= 1; bay++) {
          const lit = noise(seed, level, side, bay) > 0.72;
          const tint = lit ? 0x6aadb7 : 0x183740;
          windows.push([
            x + bay * w * 0.25,
            y,
            z + side * (d / 2 + 0.009),
            w * 0.15,
            0.13,
            0.016,
            tint,
          ]);
        }
    }
    const front = z - d / 2;
    box(x, front, w * 0.76, 0.045, 0.18, 0x395d72, base + 0.27);
    windows.push([
      x,
      base + 0.14,
      front - 0.01,
      w * 0.55,
      0.16,
      0.02,
      0x3c6577,
    ]);
  }

  box(0, 0, width, 0.12, depth, 0x142c3e, -0.15);
  for (const z of eastWest)
    box(0, z, width, 0.035, roadWidth, 0x263e51, -0.035);
  for (const x of northSouth)
    box(x, 0, crossWidth, 0.035, depth, 0x263e51, -0.035);

  // The five center streets follow the water sensors. Leave the junctions
  // clear, so the road markings and the shared radio map stay easy to read.
  for (const z of eastWest)
    for (let x = -width / 2 + 0.9; x < width / 2; x += 1.35)
      if (northSouth.every((cross) => Math.abs(x - cross) > 1.4))
        line(x, z, 0.55, 0.032, 0x789baa);
  for (const x of northSouth)
    for (let z = -depth / 2 + 0.9; z < depth / 2; z += 1.35)
      if (eastWest.every((cross) => Math.abs(z - cross) > 1.5))
        line(x, z, 0.032, 0.55, 0x789baa);

  for (const x of northSouth)
    for (const z of eastWest)
      for (const side of [-1, 1])
        for (let stripe = -2; stripe <= 2; stripe++) {
          line(x + side * 1.02, z + stripe * 0.24, 0.26, 0.095, 0x9bbac6);
          line(x + stripe * 0.22, z + side * 1.13, 0.09, 0.26, 0x9bbac6);
        }

  const facades = [0x285064, 0x315268, 0x274558, 0x36566a, 0x25485d];
  for (let row = 0; row < eastWest.length - 1; row++)
    for (let col = 0; col < northSouth.length - 1; col++) {
      const left = northSouth[col] + crossWidth / 2;
      const right = northSouth[col + 1] - crossWidth / 2;
      const north = eastWest[row] + roadWidth / 2;
      const south = eastWest[row + 1] - roadWidth / 2;
      const x = (left + right) / 2;
      const z = (north + south) / 2;
      const park = noise(row, col, 821) > 0.87;
      box(x, z, right - left, 0.06, south - north, 0x4a6371);
      box(
        x,
        z,
        right - left - 2 * pavement,
        0.075,
        south - north - 2 * pavement,
        park ? 0x18453f : 0x253e50,
      );
      if (park) {
        box(x, z, right - left - 0.85, 0.012, 0.29, 0x4b646b, 0.075);
        box(x, z, 0.29, 0.012, south - north - 0.85, 0x4b646b, 0.076);
        for (const side of [-1, 1])
          for (const end of [-1, 1])
            tree(
              x + end * (right - left) * 0.28,
              z + side * (south - north) * 0.27,
              0.64,
            );
        continue;
      }
      for (const side of [-1, 1]) {
        const kerbZ = side < 0 ? north : south;
        for (let verge = left + 0.6; verge < right - 0.6; verge += 2.1) {
          if (noise(row, col, verge, side) > 0.37)
            tree(verge, kerbZ - side * 0.2, 0.35);
          if (noise(col, row, side, verge, 21) > 0.67) {
            const parkedZ = kerbZ + side * 0.23;
            const tint =
              facades[Math.floor(noise(col, verge, 43) * facades.length)];
            box(verge + 0.45, parkedZ, 0.62, 0.11, 0.23, tint, 0.035);
            box(verge + 0.45, parkedZ, 0.33, 0.09, 0.19, 0x3d6071, 0.145);
          }
        }
      }

      const lots = Math.max(2, Math.floor((right - left) / 2.45));
      const lotWidth = (right - left - 2 * pavement) / lots;
      for (let lot = 0; lot < lots; lot++) {
        const bx = left + pavement + lotWidth * (lot + 0.5);
        const deep = south - north - 2 * pavement;
        const h = 0.72 + noise(row, col, lot, 15) * (deep > 4 ? 2.1 : 0.75);
        const facade =
          facades[Math.floor(noise(row, col, lot, 8) * facades.length)];
        building(
          bx,
          z,
          lotWidth - 0.26,
          h,
          deep - 0.56,
          facade,
          row * 1000 + col * 20 + lot,
        );
      }
    }

  function batch(
    data: Box[],
    geometry: T.BufferGeometry,
    material: T.Material,
  ) {
    const mesh = new T.InstancedMesh(geometry, material, data.length);
    const object = new T.Object3D();
    const color = new T.Color();
    data.forEach(([x, y, z, w, h, d, tint], index) => {
      object.position.set(x, y, z);
      object.scale.set(w, h, d);
      object.updateMatrix();
      mesh.setMatrixAt(index, object.matrix);
      mesh.setColorAt(index, color.setHex(tint));
    });
    scene.add(mesh);
    return mesh;
  }
  batch(
    solids,
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({
      roughness: 0.86,
      metalness: 0.08,
    }),
  );
  batch(paint, new T.BoxGeometry(), new T.MeshBasicMaterial());
  const windowMesh = batch(
    windows,
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
  );
  const changingWindows = windows.flatMap((window, index) =>
    window[6] === 0x6aadb7 && noise(641, index) < 0.18
      ? [
          {
            index,
            interval: 8 + 18 * noise(642, index),
            phase: noise(643, index),
            lit: true,
          },
        ]
      : [],
  );
  batch(
    crowns,
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({
      roughness: 1,
    }),
  );

  const sun = new T.DirectionalLight(0xa1ecff, 2.2);
  sun.position.set(-14, 13, -14);
  const rim = new T.DirectionalLight(0x72b6f8, 0.7);
  rim.position.set(10, 6, 7);
  scene.add(sun, rim, new T.HemisphereLight(0xb7ecff, 0x0a2136, 1.02));
  scene.fog = new T.FogExp2(0x061624, 0.0032);

  const lightColor = new T.Color();
  let lastSecond = -1;
  return (time: number) => {
    const second = Math.floor(time);
    if (second === lastSecond) return false;
    lastSecond = second;
    let changed = false;
    for (const window of changingWindows) {
      const tick = Math.floor(second / window.interval + window.phase);
      const lit = second === 0 || noise(644, window.index, tick) >= 0.35;
      if (window.lit === lit) continue;
      window.lit = lit;
      windowMesh.setColorAt(
        window.index,
        lightColor.setHex(lit ? 0x6aadb7 : 0x183740),
      );
      changed = true;
    }
    if (changed) windowMesh.instanceColor!.needsUpdate = true;
    return changed;
  };
}
