import * as T from "three";
import { noise } from "../../sim/model";
// One instanced block model. Roof details, glowing setbacks, trees and
// arterial lighting remain at the same coordinates across every camera.
type Box = [number, number, number, number, number, number, number];
export function district(scene: T.Scene) {
  const boxes: Box[] = [],
    lights: Box[] = [],
    trees: Box[] = [];
  const block = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    y = 0,
  ) => boxes.push([x, y + h / 2, z, w, h, d, color]);
  const gleam = (
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    color: number,
  ) => lights.push([x, y, z, w, 0.014, d, color]);
  const roofs = [0x285065, 0x244458, 0x1d3d52, 0x386075, 0x2b5364, 0x1a3246];
  block(0, 0, 120, 0.1, 95, 0x091827, -0.14);
  for (let i = -11; i < 11; i++)
    for (let j = -8; j < 8; j++) {
      const x = i * 4.8,
        z = j * 5,
        park = noise(i, j, 821) > 0.915;
      block(x + 2.4, z + 2.5, 4.36, 0.075, 4.52, park ? 0x0c3b39 : 0x193044);
      gleam(x + 0.03, 0.015, z + 2.5, 0.018, 4.8, 0x246488);
      gleam(x + 2.4, 0.015, z, 4.46, 0.018, 0x34698c);
      for (let n = 0; n < 8; n++) {
        const r = noise(i, j, n, 731);
        gleam(
          x + r * 4.8,
          0.04,
          z + 0.1,
          0.065 + r * 0.08,
          0.028,
          n % 3 ? 0xf8ab55 : 0x8ec9de,
        );
        gleam(
          x - 0.09,
          0.04,
          z + r * 5,
          0.025,
          0.08,
          n % 3 ? 0x7eb9da : 0xebb076,
        );
        if (park || r > 0.35)
          trees.push([
            x + 0.38 + 0.54 * n,
            0.24,
            z + 0.46 + r * 0.16,
            0.13 + r * 0.1,
            0.24 + r * 0.18,
            0.13 + r * 0.1,
            0x145451,
          ]);
      }
      if (park) {
        for (let n = 0; n < 33; n++)
          trees.push([
            x + 0.5 + noise(n, i) * 3.8,
            0.32,
            z + 0.72 + noise(j, n) * 3.8,
            0.24,
            0.48,
            0.24,
            0x11504e,
          ]);
        continue;
      }
      const density = Math.abs(i) <= 2 && Math.abs(j) < 2 ? 0.55 : 1;
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const rnd = (m: number) => noise(i + 11, j + 8, a, b, m);
          if (rnd(2) < 0.15) continue;
          const u = x + 1 + a * 1.4,
            v = z + 1.18 + b * 1.35;
          const h =
            (0.24 + Math.pow(rnd(41), 3) * 1.64 + (rnd(4) > 0.94 ? 2.1 : 0)) *
            density;
          const w = 0.68 + rnd(8) * 0.6,
            d = 0.72 + rnd(12) * 0.48;
          block(u, v, w, h, d, roofs[Math.floor(rnd(7) * roofs.length)], 0.08);
          block(
            u - 0.09,
            v - 0.06,
            w * 0.55,
            0.115,
            d * 0.52,
            0x36596b,
            0.08 + h,
          );
          if (rnd(43) > 0.7)
            gleam(
              u,
              0.092 + h,
              v + d * 0.47,
              w,
              0.025,
              rnd(5) > 0.6 ? 0xeca965 : 0x62a6c1,
            );
          for (let k = 1; k < h / 0.33; k++) {
            if (rnd(44 + k) > 0.55)
              gleam(
                u,
                k * 0.33,
                v + d / 2 + 0.008,
                0.6 * w,
                0.018,
                rnd(44 + k) > 0.91 ? 0xd99852 : 0x508398,
              );
          }
        }
    }
  const solid = new T.MeshStandardMaterial({
    roughness: 0.86,
    metalness: 0.08,
  });
  function batch(data: Box[], geometry: T.BufferGeometry, mat: T.Material) {
    const mesh = new T.InstancedMesh(geometry, mat, data.length);
    const obj = new T.Object3D();
    data.forEach(([x, y, z, w, h, d, color], i) => {
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, new T.Color(color));
    });
    scene.add(mesh);
  }
  batch(boxes, new T.BoxGeometry(), solid);
  batch(trees, new T.IcosahedronGeometry(1, 0), solid);
  batch(lights, new T.BoxGeometry(), new T.MeshBasicMaterial());
  const sun = new T.DirectionalLight(0xa1ecff, 2.55);
  sun.position.set(-14, 13, -14);
  const rim = new T.DirectionalLight(0x72b6f8, 0.7);
  rim.position.set(10, 6, 7);
  scene.add(sun, rim, new T.HemisphereLight(0xb7ecff, 0x0a2136, 1.02));
  // Soft radial attenuation gives the city a lit centre and distant haze.
  scene.fog = new T.FogExp2(0x061624, 0.013);
}
