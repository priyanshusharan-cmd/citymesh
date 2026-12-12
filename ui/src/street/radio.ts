// The radio layer: links, the live routing tree, report packets travelling to
// the lamp-post gateways.
// In the radio lens this whole group lifts above the street, so the network
// and the kerb it serves can be read as two layers of one place.
import * as THREE from "three";
import type { Packet, StreetWorld } from "../../sim/street/world";
import { GATEWAYS, SENSORS, bays } from "../../sim/street/mesh";
import { C, mix } from "./palette";

export const MIN_HOP = 0.22; // s: radio hops are drawn no faster than this so the eye can follow them
const NODE_Y = 0.4;
const HEAD_Y = 6.6;

// Where each radio site is drawn. Gateways are the heads of two lamp posts on
// the corner pavement at each end of Dispensary Rd.
export function sitePos(id: number, out = new THREE.Vector3()) {
  if (id < SENSORS) return out.set(bays[id].x, NODE_Y, bays[id].z);
  const west = id === GATEWAYS[0];
  return out.set(west ? -46.6 : 46.6, HEAD_Y, -7.1);
}
export const POLE = (id: number) =>
  new THREE.Vector3(id === GATEWAYS[0] ? -46.6 : 46.6, 0, -8.4);

type VisHop = {
  from: number;
  to: number;
  a: number;
  b: number;
  ok: boolean;
  attempt: number;
};

export class Radio {
  readonly group = new THREE.Group();
  private links: THREE.LineSegments;
  private edges: [number, number][] = [];
  private tree: THREE.LineSegments;
  private drops: THREE.LineSegments;
  private nodes: THREE.InstancedMesh;
  private packets: THREE.InstancedMesh;
  private routeTube: THREE.Mesh;
  private spareTube: THREE.Mesh;
  private routeKey = "";
  private schedule = new WeakMap<Packet, VisHop[]>();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private col = new THREE.Color();
  lift = 0;
  linkStrength = 0; // 0 hides the link-quality web, 1 shows it fully

  constructor(
    world: StreetWorld,
    private reduced: boolean,
  ) {
    const mesh = world.mesh;
    for (const u of mesh.sites.map((s) => s.id))
      for (const v of mesh.radio[u]) if (u < v) this.edges.push([u, v]);
    const linkPos = new Float32Array(this.edges.length * 6);
    this.edges.forEach(([u, v], i) => {
      sitePos(u, this.tmp).toArray(linkPos, i * 6);
      sitePos(v, this.tmp).toArray(linkPos, i * 6 + 3);
    });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(linkPos, 3));
    lg.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(this.edges.length * 6), 3),
    );
    this.links = new THREE.LineSegments(
      lg,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    const tg = new THREE.BufferGeometry();
    tg.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(SENSORS * 6), 3),
    );
    tg.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(SENSORS * 6), 3),
    );
    this.tree = new THREE.LineSegments(
      tg,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );

    // Drop lines tie each lifted node back to its bay. Drawn 0..-1 and scaled by the lift.
    const dp = new Float32Array(SENSORS * 6);
    for (let i = 0; i < SENSORS; i++) {
      sitePos(i, this.tmp);
      dp.set([this.tmp.x, 0, this.tmp.z, this.tmp.x, -1, this.tmp.z], i * 6);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    this.drops = new THREE.LineSegments(
      dg,
      new THREE.LineBasicMaterial({
        color: mix(C.night, C.cyan, 0.5),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );

    this.nodes = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.34, 12, 8),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      SENSORS,
    );
    for (let i = 0; i < SENSORS; i++) {
      this.nodes.setMatrixAt(i, this.m.makeTranslation(sitePos(i, this.tmp)));
      this.nodes.setColorAt(i, this.col.set(C.cyan));
    }

    this.packets = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.42, 12, 8),
      new THREE.MeshBasicMaterial({
        toneMapped: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      900,
    );
    this.packets.frustumCulled = false;
    this.packets.setColorAt(0, this.col);
    this.packets.count = 0;

    const tubeMat = (c: string, o: number) =>
      new THREE.MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity: o,
        toneMapped: false,
        depthWrite: false,
      });
    this.routeTube = new THREE.Mesh(
      new THREE.BufferGeometry(),
      tubeMat(C.cyan, 0.95),
    );
    this.spareTube = new THREE.Mesh(
      new THREE.BufferGeometry(),
      tubeMat(C.blue, 0.75),
    );

    this.group.add(
      this.links,
      this.tree,
      this.drops,
      this.nodes,
      this.routeTube,
      this.spareTube,
      this.packets,
    );
  }

  private hops(p: Packet): VisHop[] {
    let s = this.schedule.get(p);
    if (s) return s;
    s = [];
    let end = -Infinity,
      attempt = 0;
    for (const h of p.hops) {
      const a = Math.max(h.t0, end);
      const b = a + Math.max(h.t1 - h.t0, MIN_HOP);
      s.push({ from: h.from, to: h.to, a, b, ok: h.ok, attempt });
      end = b;
      if (!h.ok) attempt++;
    }
    this.schedule.set(p, s);
    return s;
  }

  update(
    w: StreetWorld,
    opts: { now: number; dt: number; selected: number | null; lens: string },
  ) {
    const { now, dt } = opts;
    const t = w.t;
    // ---- lift and layer opacity ----
    const ease = this.reduced ? 1 : 1 - Math.exp(-dt * 5);
    const wantLift = opts.lens === "radio" ? 7 : 0;
    this.lift += (wantLift - this.lift) * ease;
    this.group.position.y = this.lift;
    this.drops.scale.y = this.lift;
    (this.drops.material as THREE.LineBasicMaterial).opacity =
      Math.min(1, this.lift / 7) * 0.45;
    const wantLinks = opts.lens === "radio" ? 1 : 0;
    this.linkStrength += (wantLinks - this.linkStrength) * ease;
    (this.links.material as THREE.LineBasicMaterial).opacity =
      this.linkStrength * 0.9;
    const showLinks = opts.lens === "radio";
    this.drops.visible = this.links.visible = this.tree.visible = showLinks;
    this.packets.visible = showLinks;
    this.routeTube.visible = this.spareTube.visible = showLinks;
    this.nodes.visible = this.lift > 0.3;
    (this.tree.material as THREE.LineBasicMaterial).opacity = 0.85;

    // ---- link quality: a parked car over a sensor dims every link it has ----
    if (this.linkStrength > 0.01) {
      const colors = this.links.geometry.getAttribute(
        "color",
      ) as THREE.BufferAttribute;
      const dead = mix(C.night, C.red, 0.35);
      const good = new THREE.Color(0xffffff);
      this.edges.forEach(([u, v], i) => {
        const q = 1 - w.loss(u, v);
        this.col
          .copy(dead)
          .lerp(good, q * q)
          .multiplyScalar(0.25 + 0.75 * q);
        this.col.toArray(colors.array, i * 6);
        this.col.toArray(colors.array, i * 6 + 3);
      });
      colors.needsUpdate = true;
    }

    // ---- routing tree: each bay's next hop ----
    const pos = this.tree.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const tc = this.tree.geometry.getAttribute(
      "color",
    ) as THREE.BufferAttribute;
    const waiting = new Set(w.queued());
    const cyan = new THREE.Color(C.cyan),
      amber = new THREE.Color(C.amber);
    for (let i = 0; i < SENSORS; i++) {
      const r = w.routes[i];
      if (!r || r.length < 2 || w.dead.has(i)) {
        pos.array.fill(0, i * 6, i * 6 + 6);
        continue;
      }
      sitePos(i, this.tmp).toArray(pos.array, i * 6);
      sitePos(r[1], this.tmp).toArray(pos.array, i * 6 + 3);
      const c = waiting.has(i) ? amber : cyan;
      c.toArray(tc.array, i * 6);
      c.toArray(tc.array, i * 6 + 3);
    }
    pos.needsUpdate = tc.needsUpdate = true;

    // ---- nodes (visible when lifted) ----
    if (this.nodes.visible) {
      for (let i = 0; i < SENSORS; i++) {
        const c = w.dead.has(i)
          ? C.red
          : w.permits.has(i) || waiting.has(i)
            ? C.amber
            : C.cyan;
        this.nodes.setColorAt(i, this.col.set(c));
      }
      this.nodes.instanceColor!.needsUpdate = true;
    }

    // ---- selected bay: its route and its stored spare as tubes ----
    const sel = opts.selected;
    const route =
      sel !== null && sel < SENSORS && !w.dead.has(sel) ? w.routes[sel] : [];
    const spare =
      sel !== null && sel < SENSORS && !w.dead.has(sel) ? w.backup(sel) : [];
    const key = `${route.join()}|${spare.join()}`;
    if (key !== this.routeKey) {
      this.routeKey = key;
      this.routeTube.geometry.dispose();
      this.spareTube.geometry.dispose();
      this.routeTube.geometry =
        route.length > 1
          ? this.tube(route, 0.16, 0.9)
          : new THREE.BufferGeometry();
      this.spareTube.geometry =
        spare.length > 1
          ? this.tube(spare, 0.09, 0.45)
          : new THREE.BufferGeometry();
    }

    // ---- packets ----
    if (!showLinks) return;
    let n = 0;
    const put = (x: THREE.Vector3, scale: number, color: THREE.Color) => {
      if (n >= 900) return;
      this.m.makeScale(scale, scale, scale).setPosition(x);
      this.packets.setMatrixAt(n, this.m);
      this.packets.setColorAt(n, color);
      n++;
    };
    const blue = new THREE.Color(C.blue),
      red = new THREE.Color(C.red);
    for (const p of w.packets) {
      const s = this.hops(p);
      if (!s.length) continue;
      const loud = p.kind === "change" || p.via === "queued";
      const last = s[s.length - 1];
      if (t < s[0].a || t > last.b + 0.25) continue;
      // Find the hop on air now, or the node it is holding at between tries.
      let at = s.find((h) => t >= h.a && t <= h.b);
      const base = p.via === "queued" ? amber : cyan;
      const brightness = loud ? 1 : 0.4;
      const size = loud ? 1 : 0.55;
      if (!at) {
        const before = [...s].reverse().find((h) => h.b < t);
        const after = s.find((h) => h.a > t);
        if (before && !before.ok && after) {
          // Holding at the source between tries: a slow amber pulse.
          sitePos(after.from, this.tmp);
          const k = 0.7 + 0.3 * Math.sin(now * 9);
          put(
            this.tmp,
            size * 1.1 * k,
            this.col.copy(amber).multiplyScalar(brightness),
          );
          continue;
        }
        if (before && before.ok && before === last) at = last;
        else continue;
      }
      const f = THREE.MathUtils.clamp((t - at.a) / (at.b - at.a), 0, 1);
      sitePos(at.from, this.tmp);
      sitePos(at.to, this.tmp2);
      if (!at.ok) {
        // Out and back: the try reaches part way and fails, flashing red.
        const g = f < 0.5 ? f * 0.9 : (1 - f) * 0.9;
        const c = f < 0.5 ? (at.attempt ? blue : base) : red;
        put(
          this.tmp.lerp(this.tmp2, g),
          size * (f < 0.5 ? 1 : 1.3),
          this.col.copy(c).multiplyScalar(brightness * 1.2),
        );
        continue;
      }
      const c = at.attempt ? blue : base;
      const head = this.tmp.clone().lerp(this.tmp2, f);
      put(head, size, this.col.copy(c).multiplyScalar(brightness * 1.3));
      // A short tail shows direction of travel.
      if (loud && !this.reduced)
        for (let k = 1; k <= 3; k++) {
          const ff = Math.max(0, f - k * 0.08);
          put(
            sitePos(at.from, this.tmp2.clone()).lerp(
              sitePos(at.to, new THREE.Vector3()),
              ff,
            ),
            size * (1 - k * 0.2),
            this.col.copy(c).multiplyScalar(0.35 / k),
          );
        }
    }
    this.packets.count = n;
    this.packets.instanceMatrix.needsUpdate = true;
    if (this.packets.instanceColor)
      this.packets.instanceColor.needsUpdate = true;
  }

  // A route drawn as a tube with gentle arcs between hops, so it reads as a path through the air.
  private tube(path: number[], radius: number, rise: number) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < path.length; i++) {
      const p = sitePos(path[i], new THREE.Vector3());
      pts.push(p);
      if (i < path.length - 1) {
        const q = sitePos(path[i + 1], new THREE.Vector3());
        pts.push(
          p
            .clone()
            .lerp(q, 0.5)
            .add(new THREE.Vector3(0, rise + 0.04 * p.distanceTo(q), 0)),
        );
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    return new THREE.TubeGeometry(
      curve,
      Math.max(24, path.length * 16),
      radius,
      8,
      false,
    );
  }
}
