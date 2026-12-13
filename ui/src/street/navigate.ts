// Map-style navigation for mouse and Mac trackpad.
//
//   drag                         move: the point you grabbed stays under the cursor
//   two-finger swipe (trackpad)  turn (sideways) and tilt (up and down)
//   pinch, or ctrl + scroll      zoom towards the cursor
//   mouse wheel                  zoom towards the cursor
//   option or shift + drag       turn and tilt
//   option or shift + swipe      move
//   two-finger rotate (Safari)   turn
//   right-drag                   turn and tilt (OrbitControls)
//
// OrbitControls keeps touch screens and right-drag; everything above is done
// here, because its own panning moves at a fixed rate rather than with the
// ground under the cursor, and it treats a trackpad swipe as a zoom.
import * as THREE from "three";

const MIN_DIST = 5;
const MAX_DIST = 520;
const MIN_TILT = 0.12; // radians from straight down
const MAX_TILT = 1.42;

export class MapNav {
  private ray = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private drag: {
    id: number;
    turn: boolean;
    anchor: THREE.Vector3 | null;
    x: number;
    y: number;
  } | null = null;
  private vel = new THREE.Vector3(); // fling after a drag, metres per second
  private lastMove = { t: 0, d: new THREE.Vector3() };
  private gesture = { rot: 0, scale: 1 };

  constructor(
    private camera: THREE.PerspectiveCamera,
    private target: THREE.Vector3,
    private dom: HTMLElement,
    private world: number,
    private onInput: () => void,
    signal: AbortSignal,
    // HydraMesh reuses this with a smaller district and a short far plane, and
    // switches it off while an outage region is being drawn.
    private opts: {
      minDist?: number;
      maxDist?: number;
      fling?: number; // top speed of the glide after a drag, metres per second
      active?: () => boolean;
    } = {},
  ) {
    const o = { signal };
    dom.addEventListener("pointerdown", (e) => this.down(e), o);
    dom.addEventListener("pointermove", (e) => this.move(e), o);
    dom.addEventListener("pointerup", (e) => this.up(e), o);
    dom.addEventListener("pointercancel", (e) => this.up(e), o);
    dom.addEventListener("wheel", (e) => this.wheel(e), {
      ...o,
      passive: false,
    });
    // Safari reports trackpad pinch and rotate as gesture events.
    const g = (
      name: string,
      fn: (
        e: Event & {
          rotation: number;
          scale: number;
          clientX: number;
          clientY: number;
        },
      ) => void,
    ) =>
      dom.addEventListener(
        name,
        ((e: Event) => {
          e.preventDefault();
          fn(e as never);
        }) as EventListener,
        o,
      );
    g(
      "gesturestart",
      (e) => (this.gesture = { rot: e.rotation, scale: e.scale }),
    );
    g("gesturechange", (e) => {
      this.onInput();
      this.turn(((e.rotation - this.gesture.rot) * Math.PI) / 180, 0);
      this.zoom(-Math.log(e.scale / this.gesture.scale), e.clientX, e.clientY);
      this.gesture = { rot: e.rotation, scale: e.scale };
    });
  }

  /** Where a screen point meets the ground, or null when it points at the sky. */
  private hit(clientX: number, clientY: number) {
    const r = this.dom.getBoundingClientRect();
    // The camera may have moved since the last render: measure from where it is now.
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(
      new THREE.Vector2(
        ((clientX - r.left) / r.width) * 2 - 1,
        -((clientY - r.top) / r.height) * 2 + 1,
      ),
      this.camera,
    );
    const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.ground, p) &&
      p.distanceTo(this.camera.position) < 2000
      ? p
      : null;
  }

  private shift(d: THREE.Vector3) {
    d.y = 0;
    const t = this.target;
    const nx = THREE.MathUtils.clamp(t.x + d.x, -this.world, this.world);
    const nz = THREE.MathUtils.clamp(t.z + d.z, -this.world, this.world);
    this.camera.position.x += nx - t.x;
    this.camera.position.z += nz - t.z;
    t.set(nx, 0, nz);
  }

  private down(e: PointerEvent) {
    if (e.pointerType === "touch" || e.button !== 0) return; // touch and right-drag: OrbitControls
    if (this.opts.active && !this.opts.active()) return;
    this.onInput();
    this.vel.set(0, 0, 0);
    const turn = e.altKey || e.shiftKey;
    this.drag = {
      id: e.pointerId,
      turn,
      anchor: turn ? null : this.hit(e.clientX, e.clientY),
      x: e.clientX,
      y: e.clientY,
    };
    this.dom.setPointerCapture(e.pointerId);
  }

  private move(e: PointerEvent) {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    if (d.turn)
      this.turn(-(e.clientX - d.x) * 0.006, -(e.clientY - d.y) * 0.006);
    else if (d.anchor) {
      // Move the world so the grabbed point is under the cursor again.
      const now = this.hit(e.clientX, e.clientY);
      if (now) {
        const delta = d.anchor.clone().sub(now);
        this.shift(delta);
        const t = performance.now();
        const dt = Math.max(8, t - this.lastMove.t) / 1000;
        this.lastMove = { t, d: delta.clone().divideScalar(dt) };
      }
    }
    d.x = e.clientX;
    d.y = e.clientY;
  }

  private up(e: PointerEvent) {
    if (!this.drag || this.drag.id !== e.pointerId) return;
    // A quick release keeps a little of the drag's speed, like a map.
    if (!this.drag.turn && performance.now() - this.lastMove.t < 60)
      this.vel.copy(this.lastMove.d).clampLength(0, this.opts.fling ?? 400);
    this.drag = null;
  }

  private wheel(e: WheelEvent) {
    e.preventDefault();
    if (this.opts.active && !this.opts.active()) return;
    this.onInput();
    this.vel.set(0, 0, 0);
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * k,
      dy = e.deltaY * k;
    if (e.ctrlKey) return this.zoom(dy * 0.012, e.clientX, e.clientY); // trackpad pinch
    // A mouse wheel clicks in fixed steps; a trackpad sends small, smooth
    // deltas in both directions. (4.000244140625 is Chrome-on-Mac's wheel step.)
    const wheel =
      e.deltaMode !== 0 ||
      (e.deltaX === 0 &&
        (e.deltaY % 4.000244140625 === 0 ||
          (Math.abs(e.deltaY) >= 100 && e.deltaY % 1 === 0)));
    if (wheel && !e.altKey) return this.zoom(dy * 0.0016, e.clientX, e.clientY);
    if (!e.altKey && !e.shiftKey) {
      // Trackpad swipe: sideways turns the city, up and down tilts it.
      this.turn(dx * 0.006, -dy * 0.004); // the city turns with the fingers, like Google Maps
      return;
    }
    // Option or Shift + swipe (or Option + wheel): the map moves with the fingers.
    const a = this.hit(e.clientX, e.clientY);
    const b = this.hit(e.clientX - dx, e.clientY - dy);
    if (a && b) this.shift(a.sub(b));
  }

  /** Zoom by e^amount towards the ground point under the cursor. */
  zoom(amount: number, clientX: number, clientY: number) {
    const cam = this.camera.position,
      t = this.target;
    const p = this.hit(clientX, clientY) ?? t.clone();
    const dist = cam.distanceTo(t);
    const next = THREE.MathUtils.clamp(
      dist * Math.exp(amount),
      this.opts.minDist ?? MIN_DIST,
      this.opts.maxDist ?? MAX_DIST,
    );
    const f = next / dist;
    cam.sub(p).multiplyScalar(f).add(p);
    const nt = t.clone().sub(p).multiplyScalar(f).add(p);
    this.shift(nt.sub(t));
  }

  /** Turn round the target (yaw) and tilt (pitch), in radians. */
  turn(yaw: number, pitch: number) {
    const off = this.camera.position.clone().sub(this.target);
    const s = new THREE.Spherical().setFromVector3(off);
    s.theta += yaw;
    s.phi = THREE.MathUtils.clamp(s.phi + pitch, MIN_TILT, MAX_TILT);
    this.camera.position.copy(this.target).add(off.setFromSpherical(s));
    this.camera.lookAt(this.target);
  }

  /** Per frame: let a fling glide to a stop. */
  step(dt: number) {
    if (this.drag || this.vel.lengthSq() < 0.5) return;
    this.shift(this.vel.clone().multiplyScalar(dt));
    this.vel.multiplyScalar(Math.exp(-dt * 4.5));
  }
}
