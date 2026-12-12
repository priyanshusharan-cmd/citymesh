import * as T from "three";
import { noise } from "../../sim/model";

type Box = [number, number, number, number, number, number, number];
const eastWest = [-35, -25, -17, -10, -5, 0, 5, 10, 17, 25, 35];
const northSouth = [-47, -33, -19, -9, -1, 9, 19, 33, 47];
const roadWidth = 1.65;
const crossWidth = 1.45;
const pavement = 0.35;
const width = 110;
const depth = 84;

export function district(scene: T.Scene) {
  const solids: Box[] = [];
  const paint: Box[] = [];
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

  box(0, 0, width, 0.12, depth, 0x142c3e, -0.15);
  for (const z of eastWest)
    box(0, z, width, 0.035, roadWidth, 0x203648, -0.035);
  for (const x of northSouth)
    box(x, 0, crossWidth, 0.035, depth, 0x203648, -0.035);

  // The five center streets follow the water sensors. Leave the junctions
  // clear, so the road markings and the shared radio map stay easy to read.
  for (const z of eastWest)
    for (let x = -width / 2 + 0.9; x < width / 2; x += 1.35)
      if (northSouth.every((cross) => Math.abs(x - cross) > 1.4))
        line(x, z, 0.55, 0.032, 0x648093);
  for (const x of northSouth)
    for (let z = -depth / 2 + 0.9; z < depth / 2; z += 1.35)
      if (eastWest.every((cross) => Math.abs(z - cross) > 1.5))
        line(x, z, 0.032, 0.55, 0x648093);

  for (const x of northSouth)
    for (const z of eastWest)
      for (const side of [-1, 1])
        for (let stripe = -2; stripe <= 2; stripe++) {
          line(x + side * 1.02, z + stripe * 0.24, 0.26, 0.095, 0x8ba4b4);
          line(x + stripe * 0.22, z + side * 1.13, 0.09, 0.26, 0x8ba4b4);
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
      box(x, z, right - left, 0.06, south - north, 0x3b5362);
      box(
        x,
        z,
        right - left - 2 * pavement,
        0.075,
        south - north - 2 * pavement,
        park ? 0x18453f : 0x253e50,
      );
      if (park) continue;

      const lots = Math.max(2, Math.floor((right - left) / 2.45));
      const lotWidth = (right - left - 2 * pavement) / lots;
      for (let lot = 0; lot < lots; lot++) {
        const bx = left + pavement + lotWidth * (lot + 0.5);
        const deep = south - north - 2 * pavement;
        const h = 0.72 + noise(row, col, lot, 15) * (deep > 4 ? 2.1 : 0.75);
        const facade =
          facades[Math.floor(noise(row, col, lot, 8) * facades.length)];
        box(bx, z, lotWidth - 0.26, h, deep - 0.45, facade, 0.075);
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

  const sun = new T.DirectionalLight(0xa1ecff, 2.55);
  sun.position.set(-14, 13, -14);
  const rim = new T.DirectionalLight(0x72b6f8, 0.7);
  rim.position.set(10, 6, 7);
  scene.add(sun, rim, new T.HemisphereLight(0xb7ecff, 0x0a2136, 1.02));
  scene.fog = new T.FogExp2(0x061624, 0.013);
}
