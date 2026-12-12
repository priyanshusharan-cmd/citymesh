// The district radio layer shows local links and the route of the selected bay.
// In the radio lens this whole group lifts above the street, so the network
// and the kerb it serves can be read as two layers of one place.
import * as THREE from "three";
import type { StreetWorld } from "../../sim/street/world";
import { GATEWAYS, SENSORS, bays } from "../../sim/street/mesh";
import { C } from "./palette";

import { mapLinks, type Link } from "./network-links";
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

export class Radio {
  readonly group = new THREE.Group();
  private links: THREE.LineSegments;
  private edges: Link[] = [];
  private visibleEdges: Link[] = [];
  private outageKey: string | undefined;
  private sites: THREE.Vector3[];
  private nodes: THREE.InstancedMesh;
  private routeTube: THREE.Mesh;
  private spareTube: THREE.Mesh;
  private routeKey = "";
  private tmp = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private col = new THREE.Color();
  lift = 0;
  linkStrength = 0; // 0 hides the link-quality web, 1 shows it fully

  constructor(
    world: StreetWorld,
    private reduced: boolean,
  ) {
    const mesh = world.mesh;
    this.sites = mesh.sites.map(({ id }) => sitePos(id));
    for (const u of mesh.sites.map((s) => s.id))
      for (const v of mesh.radio[u]) if (u < v) this.edges.push([u, v]);
    const linkPos = new Float32Array(this.edges.length * 6);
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
        toneMapped: false,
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

    this.group.add(this.links, this.nodes, this.routeTube, this.spareTube);
  }

  update(
    w: StreetWorld,
    opts: { dt: number; selected: number | null; lens: string },
  ) {
    const { dt } = opts;
    // ---- lift and layer opacity ----
    const ease = this.reduced ? 1 : 1 - Math.exp(-dt * 5);
    const wantLift = opts.lens === "radio" ? 7 : 0;
    this.lift += (wantLift - this.lift) * ease;
    this.group.position.y = this.lift;
    const wantLinks = opts.lens === "radio" ? 1 : 0;
    this.linkStrength += (wantLinks - this.linkStrength) * ease;
    (this.links.material as THREE.LineBasicMaterial).opacity =
      this.linkStrength * 0.72;
    const showLinks = opts.lens === "radio";
    this.links.visible = showLinks;
    this.routeTube.visible = this.spareTube.visible = showLinks;
    this.nodes.visible = showLinks;
    if (!showLinks) return;

    const outageKey = [...w.dead.keys()].join(",");
    if (outageKey !== this.outageKey) {
      this.outageKey = outageKey;
      this.visibleEdges = mapLinks(
        this.sites,
        this.edges,
        (id) => id < SENSORS,
        (id) => w.dead.has(id),
      );
      const positions = this.links.geometry.getAttribute("position");
      for (const [index, [i, j]] of this.visibleEdges.entries()) {
        this.sites[i].toArray(positions.array, index * 6);
        this.sites[j].toArray(positions.array, index * 6 + 3);
      }
      this.links.geometry.setDrawRange(0, this.visibleEdges.length * 2);
      positions.needsUpdate = true;
    }

    // Parked cars can weaken a link. Keep it visible with a dimmer shade.
    const colors = this.links.geometry.getAttribute("color");
    for (const [index, [i, j]] of this.visibleEdges.entries()) {
      const quality = 1 - w.loss(i, j);
      this.col.setScalar(0.34 + 0.66 * quality);
      this.col.toArray(colors.array, index * 6);
      this.col.toArray(colors.array, index * 6 + 3);
    }
    colors.needsUpdate = true;

    const waiting = new Set(w.queued());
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
