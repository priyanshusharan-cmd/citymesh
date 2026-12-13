import { useEffect, useRef } from "react";
import * as T from "three";
import { gsap } from "gsap";
import { effects } from "./effects";
import { district } from "./district";
import { MapNav } from "../street/navigate";
import { type Frame, type City, nameOf, noise } from "../../sim/model";
export type Lens = "Radio" | "Pipes" | "Twin" | "Risk" | "Blind";
type Props = {
  city: City;
  frame: Frame;
  selected: number;
  lens: Lens;
  split: number;
  reset: number;
  region: boolean;
  route?: number[];
  second?: number[];
  focus?: number;
  follow?: number;
  highlight: boolean;
  reduce: boolean;
  /** Glide the camera to a sensor when it is picked (the Inspect tool). */
  glide?: boolean;
  onPick: (n: number[]) => void;
};
type Point = { x: number; y: number };
const WORLD = 140; // how far the camera's target may wander from the district centre
const cyan = "#53eafd",
  mint = "#51ffbf",
  amber = "#ffc073",
  red = "#ff6351";
export default function CityView(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    const root = host.current!,
      scene = new T.Scene(),
      camera = new T.PerspectiveCamera(38, 1, 0.2, 480);
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d")!;
    let gl: T.WebGLRenderer | undefined;
    let updateWindows: ReturnType<typeof district> | undefined;
    try {
      const surface = document.createElement("canvas");
      if (surface.getContext("webgl2", { antialias: true, alpha: true })) {
        gl = new T.WebGLRenderer({
          canvas: surface,
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
        });
        updateWindows = district(scene);
        root.appendChild(gl.domElement);
      }
    } catch {
      gl = undefined;
    }
    root.appendChild(canvas);
    const markers = effects(scene);
    const mobile = () => window.innerWidth <= 740;
    let w = 0,
      h = 0,
      raf = 0,
      points: Point[] = [],
      old = "",
      moving = true,
      animationTime = 0,
      lastDraw = -100,
      drag: Point | null = null,
      hover: Point | null = null,
      corner: Point | null = null;
    const rig = {
      angle: 0.5,
      pitch: 0.56,
      r: 35,
      x: -6,
      z: 3,
      fade: 1,
      split: 2,
    };
    // Map navigation shared with StreetMesh (ui/src/street/navigate.ts): drag to
    // move, pinch or wheel to zoom, two-finger swipe or shift-drag to turn and
    // tilt. It moves the camera; each frame reads the rig back from it.
    const abort = new AbortController(),
      target = new T.Vector3(rig.x, 0, rig.z),
      placed = new T.Vector3(),
      keys = new Set<string>();
    const nav = new MapNav(
      camera,
      target,
      canvas,
      WORLD,
      () => {
        gsap.killTweensOf(rig);
        moving = true;
      },
      abort.signal,
      {
        minDist: 10,
        maxDist: 230,
        fling: 40,
        active: () => !latest.current.region,
      },
    );
    const typing = (e: KeyboardEvent) =>
      ["INPUT", "SELECT", "TEXTAREA"].includes(
        (e.composedPath()[0] as HTMLElement)?.tagName,
      );
    addEventListener(
      "keydown",
      (e) => {
        if (!typing(e) && !e.metaKey && !e.ctrlKey) keys.add(e.code);
      },
      { signal: abort.signal },
    );
    addEventListener("keyup", (e) => keys.delete(e.code), {
      signal: abort.signal,
    });
    addEventListener("blur", () => keys.clear(), { signal: abort.signal });
    let arrived = false,
      lastStep = 0,
      lastCamera = "";
    const resize = new ResizeObserver(() => {
      w = 0;
    });
    resize.observe(root);
    function pose(p: Props) {
      const narrow = mobile(),
        tall = narrow
          ? Math.max(1, (root.clientHeight / root.clientWidth) * 0.87)
          : 1;
      const site = p.city.sites[p.focus ?? p.follow ?? 35];
      const [angle, pitch, r, x, z, fade] = [
        0.28,
        0.94,
        Math.max(48, 87 / (w / h)),
        0,
        0,
        p.lens === "Pipes" ? 0.18 : p.lens === "Twin" ? 0.42 : 1,
      ];
      const close = p.focus !== undefined;
      const responding =
        p.follow !== undefined && !close && (narrow || w === window.innerWidth);
      const target = {
        angle,
        pitch,
        r: (close ? 19 : responding ? 35 : r) * tall,
        x: close ? site.x : responding ? site.x * 0.76 + (narrow ? 0 : 4) : x,
        z: close ? site.z : responding ? site.z * 0.86 + (narrow ? 5 : 0) : z,
        fade,
        split: p.split,
      };
      // Changing lens only fades layers; the camera stays where the user put it.
      const cameraKey = [p.reset, p.focus, p.follow].join();
      const keepView = arrived && cameraKey === lastCamera;
      lastCamera = cameraKey;
      const goal = keepView
        ? { fade: target.fade, split: target.split }
        : target;
      // First load: settle from a high overview onto the district, like StreetMesh.
      const first = !arrived && !p.reduce;
      if (first) Object.assign(rig, { r: 210, pitch: 1.2, angle: 0.05 });
      arrived = true;
      // A lens change (or the first resize) must not cut short a camera move.
      if (keepView) gsap.killTweensOf(rig, "fade,split");
      else gsap.killTweensOf(rig);
      gsap.to(rig, {
        ...goal,
        duration: p.reduce
          ? 0
          : first
            ? 1.6
            : keepView
              ? 0.5
              : responding
                ? 0.92
                : 1.5,
        ease: "power3.inOut",
        onUpdate() {
          moving = true;
        },
      });
    }
    const project = (x: number, y: number, z: number) => {
      const v = new T.Vector3(x, y, z).project(camera);
      return { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2 };
    };
    function glow(p: Point, r: number, color: string, alpha: number) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, color + "00");
      ctx.fillStyle = g;
      ctx.globalAlpha = alpha;
      ctx.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
      ctx.globalAlpha = 1;
    }
    function dot(p: Point, r: number, color: string, ring = false) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (ring) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    function edge(
      a: Point,
      b: Point,
      color: string,
      width: number,
      arc = 0,
      phase?: number,
    ) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - arc, b.x, b.y);
      ctx.stroke();
      if (phase !== undefined) {
        const t = phase % 1;
        const head = {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t - 2 * arc * t * (1 - t),
        };
        glow(head, 10, cyan, 0.7);
        dot(head, 1.65, "#edffff");
      }
    }
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < (latest.current.reduce ? 105 : 24) && !moving)
        return;
      const dt = Math.min(0.1, (now - lastStep) / 1000);
      lastStep = now;
      nav.step(dt);
      if (keys.size) steer(dt);
      // The user moved the camera through MapNav: take the rig from it.
      if (camera.position.distanceToSquared(placed) > 1e-8) {
        const off = camera.position.clone().sub(target);
        rig.r = off.length();
        rig.pitch = Math.asin(off.y / rig.r);
        rig.angle = Math.atan2(off.x, off.z);
        rig.x = target.x;
        rig.z = target.z;
        moving = true;
      }
      animationTime += Math.min(100, now - lastDraw);
      lastDraw = now;
      const p = latest.current,
        c = p.city,
        f = p.frame;
      if (!w) {
        w = root.clientWidth;
        h = root.clientHeight;
        const dpr = Math.min(devicePixelRatio, 1.6);
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.scale(dpr, dpr);
        gl?.setPixelRatio(Math.min(1.4, dpr));
        gl?.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        old = "";
        moving = true;
      }
      const key = [
        p.lens,
        p.reset,
        p.focus,
        p.follow,
        p.split,
        p.reduce,
      ].join();
      if (key !== old) {
        pose(p);
        old = key;
        moving = true;
      }
      const time = p.reduce ? 0 : animationTime * 0.001;
      const theta = rig.angle;
      const dist = rig.r * Math.cos(rig.pitch);
      camera.position.set(
        rig.x + Math.sin(theta) * dist,
        rig.r * Math.sin(rig.pitch),
        rig.z + Math.cos(theta) * dist,
      );
      camera.lookAt(rig.x, 0, rig.z);
      camera.updateMatrixWorld();
      target.set(rig.x, 0, rig.z);
      placed.copy(camera.position);
      const animated = markers(c, f, time);
      const windowsChanged = updateWindows?.(time);
      if (gl && (moving || windowsChanged || (animated && !p.reduce))) {
        gl.render(scene, camera);
        gl.domElement.style.opacity = String(rig.fade);
      }
      moving = false;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";
      const down = new Set(f.down),
        hot = new Set(f.alarm?.evidence.map((r) => r.id));
      const pipes = p.lens === "Pipes" || p.lens === "Twin",
        radio = p.lens !== "Pipes";
      const below = c.sites.map((s) =>
        project(s.x, -(radio ? rig.split : 0), s.z),
      );
      points = c.sites.map((s) =>
        project(
          s.x,
          radio ? (s.id >= 120 ? 3 : 1.3 + noise(s.id, 7) * 0.35) : 0,
          s.z,
        ),
      );
      if (!gl) {
        for (let i = -16; i < 17; i++) {
          edge(project(i * 2, 0, -18), project(i * 2, 0, 18), "#194360", 1);
          edge(project(-32, 0, i * 2), project(32, 0, i * 2), "#194360", 1);
        }
      }
      if (pipes) {
        c.pipes.forEach((list, i) => {
          if (radio) edge(points[i], below[i], "#7ecefe45", 0.8);
          for (const j of list)
            if (i < j) {
              const color = hot.has(i) || hot.has(j) ? amber : "#50baff";
              edge(below[i], below[j], color + "40", 7);
              edge(below[i], below[j], color, 2, 0, time * 0.58 + noise(i, j));
            }
        });
      }
      if (p.lens === "Risk") {
        c.sites.forEach(({ id, zone }) => {
          if (id < 120)
            glow(
              points[id],
              38,
              down.has(id)
                ? red
                : [cyan, amber, mint, "#6da2ff", "#a090ff"][zone],
              0.28,
            );
        });
      }
      if (radio)
        c.radio.forEach((list, i) => {
          for (const j of list)
            if (i < j && !down.has(i) && !down.has(j)) {
              edge(points[i], points[j], "#73c8e03f", 0.85, 5);
            }
        });
      function route(ids: number[], color: string) {
        const broken = ids.some((id) => down.has(id));
        ids.slice(1).forEach((b, k) => {
          const a = ids[k],
            dead = down.has(a) || down.has(b),
            col = dead ? red : color;
          const arc = 8;
          edge(points[a], points[b], col + "39", 8, arc);
          edge(
            points[a],
            points[b],
            col,
            2.1,
            arc,
            broken ? undefined : time * 0.76,
          );
          if (!broken && ids === p.route) {
            const step = ((time * 0.39) % 1) * (ids.length - 1) - k;
            if (step >= 0 && step < 1) {
              const u = points[a],
                v = points[b];
              const head = {
                x: u.x + (v.x - u.x) * step,
                y: u.y + (v.y - u.y) * step - 2 * arc * step * (1 - step),
              };
              glow(head, 23, color, 0.95);
              dot(head, 3.5, "#ffffff");
            }
          }
        });
      }
      if (radio) {
        route(p.second ?? [], amber);
        route(p.route ?? [], cyan);
      }
      if (p.highlight && !p.reduce) {
        const targets = f.action.ids.length
          ? f.action.ids
          : f.alarm?.location != null
            ? [f.alarm.location]
            : [];
        for (const id of targets) {
          const color = down.has(id)
            ? red
            : f.action.kind === "restore"
              ? mint
              : amber;
          const t = (time * 0.89) % 1;
          ctx.globalAlpha = 0.95 * (1 - t);
          dot(points[id], 9 + t * 27, color, true);
          ctx.globalAlpha = 1;
        }
      }
      const near =
        hover && !drag
          ? points.findIndex(
              (pt) => Math.hypot(pt.x - hover!.x, pt.y - hover!.y) < 13,
            )
          : -1;
      canvas.style.cursor = near !== -1 ? "pointer" : "";
      c.sites.forEach(({ id: i, x, z }) => {
        const g = i >= 120,
          pt = points[i],
          dead = down.has(i),
          picked = p.selected === i;
        if (pt.x < -100 || pt.x > w + 100 || pt.y < -100 || pt.y > h + 100)
          return;
        const suspect = f.alarm?.location === i;
        const blind = p.lens === "Blind" && i < 120 && !f.watched.includes(i);
        const color = dead
          ? red
          : blind
            ? "#ea72ae"
            : hot.has(i) || suspect
              ? amber
              : g
                ? mint
                : f.fading.includes(i) || f.permits.includes(i)
                  ? amber
                  : cyan;
        const r = g ? 5 : picked ? 4 : 2.25;
        if (radio) edge(project(x, 0, z), pt, color + "66", 0.85);
        if (dead || blind || suspect || picked || g || hot.has(i)) {
          glow(pt, 32, color, 0.45);
          dot(pt, 8 + Math.sin(time * 2) * 1.3, color, true);
        }
        glow(pt, 10, color, 0.75);
        dot(pt, r + 1, "#072333");
        dot(pt, r, color);
        if (!dead) dot(pt, r * 0.46, "#edffff");
        else {
          edge(
            { x: pt.x - 3, y: pt.y - 3 },
            { x: pt.x + 3, y: pt.y + 3 },
            "#ffffff",
            1.2,
          );
        }
        if (g || picked || suspect || i === near) {
          const text = (suspect ? f.alarm!.type + "  " : "") + nameOf(i);
          ctx.font = '11px "IBM Plex Mono",monospace';
          const size = ctx.measureText(text).width;
          ctx.fillStyle = "#031521e8";
          ctx.fillRect(pt.x - size / 2 - 6, pt.y - 36, size + 12, 19);
          ctx.fillStyle = color;
          ctx.fillText(text, pt.x - size / 2, pt.y - 23);
        }
      });
      if (drag && corner && p.region) {
        ctx.fillStyle = "#ff583030";
        ctx.fillRect(drag.x, drag.y, corner.x - drag.x, corner.y - drag.y);
      }
    }
    /** W A S D / arrows glide over the ground at a speed that suits the zoom; Q E turn. */
    function steer(dt: number) {
      const k = (c: string) => (keys.has(c) ? 1 : 0);
      const fwd = k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown"),
        side = k("KeyD") + k("ArrowRight") - k("KeyA") - k("ArrowLeft"),
        spin = k("KeyE") - k("KeyQ");
      if (!fwd && !side && !spin) return;
      gsap.killTweensOf(rig);
      const v = rig.r * 0.9 * dt,
        a = rig.angle;
      rig.x = T.MathUtils.clamp(
        rig.x - Math.sin(a) * fwd * v + Math.cos(a) * side * v,
        -WORLD,
        WORLD,
      );
      rig.z = T.MathUtils.clamp(
        rig.z - Math.cos(a) * fwd * v - Math.sin(a) * side * v,
        -WORLD,
        WORLD,
      );
      rig.angle += spin * 1.4 * dt;
      moving = true;
    }
    const xy = (e: PointerEvent) => ({ x: e.offsetX, y: e.offsetY });
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = corner = xy(e);
    };
    canvas.onpointermove = (e) => {
      hover = xy(e);
      if (!drag || !corner) return;
      const q = xy(e);
      corner = q;
    };
    canvas.onpointerleave = () => {
      hover = null;
    };
    canvas.onpointercancel = () => {
      drag = corner = null;
    };
    canvas.onpointerup = (e) => {
      if (!drag || !corner) return;
      const a = drag,
        b = xy(e);
      drag = corner = null;
      const d = points.map((pt) => Math.hypot(b.x - pt.x, b.y - pt.y));
      if (latest.current.region) {
        const ids = points.flatMap((v, i) =>
          (v.x - a.x) * (v.x - b.x) <= 0 &&
          (v.y - a.y) * (v.y - b.y) <= 0 &&
          i < 120
            ? [i]
            : [],
        );
        if (ids.length) latest.current.onPick(ids);
      } else if (Math.hypot(a.x - b.x, a.y - b.y) < 6 && Math.min(...d) < 24) {
        const id = d.indexOf(Math.min(...d)),
          p = latest.current;
        p.onPick([id]);
        if (p.glide && !p.reduce) {
          // Close-up: glide over the picked sensor, coming in if we are far out.
          const site = p.city.sites[id];
          gsap.killTweensOf(rig);
          gsap.to(rig, {
            x: site.x,
            z: site.z,
            r: Math.min(rig.r, 42),
            duration: 0.8,
            ease: "power3.inOut",
            onUpdate() {
              moving = true;
            },
          });
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      abort.abort();
      resize.disconnect();
      cancelAnimationFrame(raf);
      gsap.killTweensOf(rig);
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose();
          obj.material.dispose();
          if (obj instanceof T.InstancedMesh) obj.dispose();
        }
      });
      gl?.dispose();
      root.replaceChildren();
    };
  }, []);
  return (
    <div
      className={"city " + (props.region ? "region" : "")}
      ref={host}
      aria-label="District twin. Drag to move, pinch or scroll to zoom, shift-drag to turn, select a sensor to inspect."
    />
  );
}
