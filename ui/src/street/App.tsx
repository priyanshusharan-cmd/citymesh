import { useEffect, useMemo, useRef, useState } from "react";
import {
  Car as CarIcon,
  Construction,
  LocateFixed,
  RotateCcw,
  RotateCw,
  MousePointer2,
  Pause,
  Play,
  Wrench,
  Zap,
} from "lucide-react";
import * as THREE from "three";
import { Live, NAMES, type Metrics } from "./live";
import { StreetView, type Lens, type Pick } from "./view";
import {
  STREETS,
  STREET_Z,
  bays,
  label,
  PER_SIDE,
} from "../../sim/street/mesh";
import { ScenarioSwitch } from "../shell/ScenarioSwitch";
import { demand } from "../../sim/street/world";
import { FREE_FRESH } from "../../sim/street/estimate";
import { strategies, type Strategy } from "../../sim/core";

type Tool = "inspect" | "break" | "roadwork" | "park" | "repair";
const TOOLS: { id: Tool; name: string; hint: string; icon: typeof Zap }[] = [
  {
    id: "inspect",
    name: "Inspect",
    hint: "Click a bay or a car to see what the network knows",
    icon: MousePointer2,
  },
  {
    id: "break",
    name: "Break node",
    hint: "Click any sensor or pole to knock it out, and watch the mesh reroute",
    icon: Zap,
  },
  {
    id: "repair",
    name: "Repair node",
    hint: "Click a red sensor or pole to bring it back",
    icon: Wrench,
  },
  {
    id: "roadwork",
    name: "Roadwork",
    hint: "Click a district bay: roadwork cuts six sensors 20 s later",
    icon: Construction,
  },
];
const LENSES: { id: Lens; name: string; hint: string }[] = [
  { id: "street", name: "City", hint: "The street as a driver sees it" },
  {
    id: "radio",
    name: "Network",
    hint: "Every radio link and message, citywide",
  },
  {
    id: "signs",
    name: "Sign check",
    hint: "Green: the sign is right. Red: it says free but the bay is taken. Amber: unknown",
  },
];
// Event names in plain words.
const KIND: Record<string, string> = {
  Spare: "Backup route",
  Discovery: "Rerouted",
  Buffered: "Waiting",
  Lost: "Lost",
  Outage: "Sensor down",
  Roadwork: "Roadwork",
  Permit: "Permit",
  "Pre-heal": "Rerouted early",
  Restore: "Fixed",
  Fade: "Unknown",
  Late: "Slow update",
  You: "You",
  Note: "Note",
};
const KERB_NAME = (z: number) =>
  `${STREETS[Math.floor(z / 2)]} · ${z % 2 ? "south" : "north"}`;
const clock = (h: number) =>
  `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v)}%`);

// A number that rolls in when it changes: the eye catches which sign moved.
function Roll({
  value,
  className,
}: {
  value: string | number;
  className?: string;
}) {
  return (
    <span className={`roll ${className ?? ""}`}>
      <span key={value}>{value}</span>
    </span>
  );
}

export function App() {
  const reduced = useMemo(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const host = useRef<HTMLDivElement>(null);
  const liveRef = useRef<Live>(null);
  const viewRef = useRef<StreetView>(null);
  const signRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);
  const [tool, setTool] = useState<Tool>("inspect");
  const [lens, setLens] = useState<Lens>("street");
  const [selected, setSelected] = useState<Pick>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const toolRef = useRef(tool);
  toolRef.current = tool;

  if (!liveRef.current) liveRef.current = new Live(7, "Full", 19.5);
  const live = liveRef.current;
  if (import.meta.env.DEV)
    (window as unknown as { street: unknown }).street = { live, view: viewRef };

  useEffect(() => {
    let view: StreetView;
    try {
      view = new StreetView(host.current!, live.main, reduced);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "WebGL is not available");
      return;
    }
    viewRef.current = view;
    live.onLens = (l) => setLens(l);
    const insets = { left: 206, right: 352, top: 64, bottom: 100 };
    const layout = () => {
      insets.right = innerWidth < 1100 ? 300 : 352;
      view.setInsets(insets);
    };
    layout();
    addEventListener("resize", layout);

    let last = performance.now() / 1000,
      lastUi = 0,
      raf = 0;
    const anchor = new THREE.Vector3();
    const loop = () => {
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, now - last);
      last = now;
      const alpha = live.advance(dt);
      view.frame(
        live.main,
        alpha,
        dt,
        now,
        live.playing ? Math.min(dt, 0.1) * live.speed : 0,
      );
      // Signs and street names follow the camera every frame.
      for (let z = 0; z < 6; z++) {
        const el = signRefs.current[z];
        if (!el) continue;
        const s = Math.floor(z / 2);
        // Each sign stands where its traffic enters: eastbound (north kerb) at the
        // west end, westbound (south kerb) at the east end.
        const p = view.project(
          anchor.set(z % 2 ? 47 : -47, 2.4, STREET_Z[s] + (z % 2 ? 1 : -1) * 8),
        );
        if (!p) {
          el.style.transform = "translate(-999px,-999px)";
          continue;
        }
        // Keep every sign in the open part of the stage, never under a panel.
        const hw = el.offsetWidth / 2 + 8;
        const x = Math.min(
          Math.max(p.x, insets.left + hw),
          innerWidth - insets.right - hw,
        );
        const y = Math.min(
          Math.max(p.y, insets.top + el.offsetHeight + 8),
          innerHeight - insets.bottom - 8,
        );
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
      if (now - lastUi > 0.12) {
        lastUi = now;
        setTick((t) => t + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    // Click vs drag: only a press that barely moved counts as a click.
    const canvas = view.renderer.domElement;
    let down: { x: number; y: number } | null = null;
    const rel = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => (down = rel(e));
    const onMove = (e: PointerEvent) => {
      const p = rel(e);
      view.hovered = view.pick(p.x, p.y);
      canvas.style.cursor = view.hovered ? "pointer" : "grab";
      const tip = tipRef.current;
      if (tip) {
        const h = view.hovered;
        tip.textContent =
          h?.kind === "bay"
            ? (() => {
                const zone = Math.floor(h.id / PER_SIDE);
                const { free, unknown } = live.kerbs(live.main)[zone];
                return `${KERB_NAME(zone)} · ${free} free${unknown ? ` · ${unknown} unknown` : ""}`;
              })()
            : h?.kind === "car"
              ? `Car ${h.id}`
              : "";
        tip.style.opacity = h ? "1" : "0";
        tip.style.transform = `translate(${p.x + 14}px, ${p.y + 12}px)`;
      }
    };
    const onLeave = () => {
      view.hovered = null;
      if (tipRef.current) tipRef.current.style.opacity = "0";
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const p = rel(e);
      const moved = Math.hypot(p.x - down.x, p.y - down.y);
      down = null;
      if (moved > 5) return;
      const hit = view.pick(p.x, p.y);
      const t = toolRef.current;
      // Break and Fix also work on the city mesh outside the district.
      if (!hit && (t === "break" || t === "repair"))
        view.cityToggle(p.x, p.y, t === "repair");
      else act(hit);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).closest("button, input, select, summary, a")
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        live.playing = !live.playing;
      } else if (e.key === "Escape") select(null);
    };
    addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", layout);
      removeEventListener("keydown", onKey);
      view.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (viewRef.current) viewRef.current.lens = lens;
  }, [lens]);

  function select(p: Pick) {
    setSelected(p);
    if (viewRef.current) viewRef.current.selected = p;
  }

  function playIncident() {
    live.playIncident();
    viewRef.current?.focusStreet(0);
    select({ kind: "bay", id: 7 });
  }

  function act(p: Pick) {
    const t = toolRef.current;
    if (!p) return select(null);
    if (p.kind === "car" || t === "inspect") return select(p);
    const id = p.id;
    if (t === "break")
      live.main.dead.has(id) ? live.repair(id) : live.breakSensor(id);
    if (t === "repair") live.repair(id);
    if (t === "roadwork") live.roadwork(id);
    if (t === "park" && !live.sendCar(id))
      live.note(`${label(id)} is not free; pick an empty bay`);
    select(p);
  }

  const w = live.main;
  const m = live.metrics(live.main);
  const r = live.metrics(live.other);
  const kerbs = live.kerbs(live.main);

  if (failed)
    return (
      <div className="street-app">
        <div className="state-msg">
          <h1>The 3D street could not start</h1>
          <p>
            {failed}. Try a browser with WebGL turned on; the recorded run is in
            recordings/street.json.
          </p>
        </div>
      </div>
    );

  return (
    <div className="street-app">
      <div className="stage" ref={host} />

      {/* Kerb signs: what a driver sees. */}
      <div className="overlay">
        {lens === "signs" &&
          kerbs.map((k, z) => (
            <div
              key={z}
              ref={(el) => void (signRefs.current[z] = el)}
              className={`sign ${lens === "signs" && k.wrong ? "is-wrong" : ""}`}
            >
              <div className="sign-name">{KERB_NAME(z)}</div>
              <div className="sign-row">
                <Roll value={k.free} className="sign-free" />
                <span className="sign-unit">free</span>
                {k.unknown > 0 && (
                  <span className="sign-unknown">
                    <Roll value={k.unknown} /> unknown
                  </span>
                )}
              </div>
              {lens === "signs" && (
                <div className="sign-truth">
                  street: {k.truthFree} free
                  {k.wrong ? ` · ${k.wrong} shown free are taken` : ""}
                </div>
              )}
            </div>
          ))}
        <div className="tip" ref={tipRef} />
      </div>

      <header className="bar">
        <div className="brand">
          <strong>Parking</strong>
        </div>
        <ScenarioSwitch active="street" />
      </header>

      <nav className="rail" aria-label="Map controls">
        <h2>Map controls</h2>
        <div className="seg" role="radiogroup" aria-label="What to show">
          {LENSES.map((l) => (
            <button
              key={l.id}
              role="radio"
              aria-checked={lens === l.id}
              className={lens === l.id ? "on" : ""}
              onClick={() => setLens(l.id)}
              title={l.hint}
            >
              {l.name}
            </button>
          ))}
        </div>
        <hr />
        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={tool === t.id ? "on" : ""}
            onClick={() => setTool(t.id)}
            title={t.hint}
            aria-pressed={tool === t.id}
          >
            <t.icon size={18} strokeWidth={1.75} />
            <span>{t.name}</span>
          </button>
        ))}
        <hr />
        <button
          onClick={() => viewRef.current?.home()}
          title="Back to the whole district"
        >
          <LocateFixed size={18} strokeWidth={1.75} />
          <span>Recentre</span>
        </button>
        <div className="turn" role="group" aria-label="Turn the view">
          <button
            onClick={() => viewRef.current?.turnBy(Math.PI / 4)}
            title="Turn left (Q)"
            aria-label="Turn left"
          >
            <RotateCcw size={16} strokeWidth={1.75} />
          </button>
          <button
            onClick={() => viewRef.current?.turnBy(-Math.PI / 4)}
            title="Turn right (E)"
            aria-label="Turn right"
          >
            <RotateCw size={16} strokeWidth={1.75} />
          </button>
        </div>
        {tool !== "inspect" && (
          <p className="tool-guide" role="status">
            {TOOLS.find((item) => item.id === tool)?.hint}
          </p>
        )}
        <hr />
        <h2>Simulation</h2>
        <div className="transport">
          <button
            className="icon"
            onClick={() => (live.playing = !live.playing)}
            aria-label={live.playing ? "Pause" : "Play"}
            title={live.playing ? "Pause" : "Play"}
          >
            {live.playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            className="speed"
            onClick={() => (live.speed = live.speed >= 8 ? 1 : live.speed * 2)}
            title="Speed"
          >
            {live.speed}×
          </button>
          <label className="check">
            <input
              type="checkbox"
              checked={!live.dayRun}
              onChange={(e) => {
                live.dayRun = !e.target.checked;
                setTick((tick) => tick + 1);
              }}
            />
            Lock time of day
          </label>
          <Clock hour={w.hour} onHour={(h) => live.setHour(h)} />
          <label
            className="pick"
            title="Which healing strategy runs this street"
          >
            <span>Healing</span>
            <select
              value={live.mode}
              onChange={(e) => live.setMode(e.target.value as Strategy)}
            >
              {strategies.map((s: Strategy) => (
                <option key={s} value={s}>
                  {NAMES[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </nav>

      {lens !== "street" && (
        <div className="lens-note" role="note">
          {LENSES.find((l) => l.id === lens)!.hint}
          {lens === "radio" && (
            <span> · only the parking district is measured</span>
          )}
        </div>
      )}

      {live.caption && (
        <div className="caption" role="status">
          <span className="caption-step">
            Incident {live.caption.index} / 5
          </span>
          <p>{live.caption.text}</p>
          <button onClick={() => live.stopIncident()}>Stop</button>
        </div>
      )}

      <aside className="side">
        {selected ? (
          <>
            {selected.kind === "bay" &&
              (() => {
                const zone = Math.floor(selected.id / PER_SIDE);
                const { free, unknown } = kerbs[zone];
                return (
                  <p className="kerb-summary">
                    {KERB_NAME(zone)} · {free} free
                    {unknown ? ` · ${unknown} unknown` : ""}
                  </p>
                );
              })()}
            <Inspector live={live} selected={selected} />
          </>
        ) : (
          <CityPanel view={viewRef.current} onIncident={playIncident} />
        )}
        <details className="feed">
          <summary>Recent events</summary>
          {live.feed.length === 0 ? (
            <p className="empty">Nothing yet.</p>
          ) : (
            <ol>
              {live.feed.slice(0, 6).map((e) => (
                <li key={e.id} className={`tone-${e.tone}`}>
                  <i aria-hidden="true" />
                  <b>{KIND[e.kind] ?? e.kind}</b>
                  <time>{mmss(e.t)}</time>
                  <span>{e.text}</span>
                </li>
              ))}
            </ol>
          )}
        </details>
      </aside>

      <footer className="dock">
        <div className="metrics">
          <Metric
            name="Signs correct"
            v={pct(m.right)}
            vs={pct(r.right)}
            rival={NAMES[live.rivalMode]}
            good={m.right >= r.right}
          />
          <Metric
            name="Full bays shown free"
            v={String(m.falseFree)}
            vs={String(r.falseFree)}
            rival={NAMES[live.rivalMode]}
            bad={m.falseFree > 0}
            good={m.falseFree === 0}
          />
          <Metric
            name="Updates in 30 s"
            v={pct(m.onTime)}
            vs={pct(r.onTime)}
            rival={NAMES[live.rivalMode]}
            good={(m.onTime ?? 0) >= (r.onTime ?? 0)}
          />
        </div>
      </footer>
    </div>
  );
}

function Metric(p: {
  name: string;
  v: string;
  vs: string;
  rival: string;
  good?: boolean;
  bad?: boolean;
}) {
  return (
    <div className={`metric ${p.bad ? "bad" : p.good ? "good" : ""}`}>
      <div className="metric-name">{p.name}</div>
      <div className="metric-v">
        <Roll value={p.v} />
      </div>
      <div className="metric-vs">
        {p.rival}: <b>{p.vs}</b>
      </div>
    </div>
  );
}

// Clock slider drawn over the day's demand curve, so the user sees why 19:30 is hard.
function Clock({
  hour,
  onHour,
}: {
  hour: number;
  onHour: (h: number) => void;
}) {
  const path = useMemo(() => {
    const pts = Array.from(
      { length: 49 },
      (_, i) => `${(i / 48) * 100},${28 - demand(i / 2) * 24}`,
    );
    return `M0,28 L${pts.join(" L")} L100,28 Z`;
  }, []);
  return (
    <div className="clock">
      <svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
        <path d={path} />
      </svg>
      <input
        type="range"
        min={0}
        max={23.99}
        step={0.05}
        value={hour}
        onChange={(e) => onHour(+e.target.value)}
        aria-label="Time of day"
      />
      <div className="clock-read">
        <b>{clock(hour)}</b> {Math.round(demand(hour) * 100)}% of bays wanted
      </div>
    </div>
  );
}

function Inspector({ live, selected }: { live: Live; selected: Pick }) {
  const w = live.main;
  if (!selected) return null;
  if (selected.kind === "car") {
    const car = w.traffic.cars.find((c) => c.id === selected.id);
    if (!car)
      return (
        <section className="inspector">
          <h2>Car {selected.id}</h2>
          <p className="empty">This car has driven off the street.</p>
        </section>
      );
    const doing =
      car.mode === "parked"
        ? `Parked in ${label(car.target!)}`
        : car.mode === "reverse"
          ? `Reversing into ${label(car.target!)}`
          : car.mode === "waiting"
            ? "Indicating, waiting for a gap to pull out"
            : car.mode === "pullout"
              ? "Pulling out"
              : car.target !== null
                ? `Driving to ${label(car.target)}`
                : "No free bay on this kerb; driving round the block";
    return (
      <section className="inspector">
        <h2>Car {car.id}</h2>
        <dl>
          <dt>Now</dt>
          <dd>{doing}</dd>
          <dt>Kerbs tried</dt>
          <dd className="mono">{car.searches + 1}</dd>
          <dt>Searching for</dt>
          <dd className="mono">
            {car.parkedAt === null
              ? `${Math.round(w.t - car.spawnedAt)} s`
              : `found in ${Math.round(car.parkedAt - car.spawnedAt)} s`}
          </dd>
          <dt>Speed</dt>
          <dd className="mono">{(car.v * 3.6).toFixed(0)} km/h</dd>
        </dl>
        <p className="note">
          Drivers choose a kerb from its sign. A sign that calls a full bay free
          costs them a loop of the block.
        </p>
      </section>
    );
  }
  const id = selected.id;
  const b = bays[id];
  const shown = w.belief.shown(id, w.t);
  const rep = w.belief.last[id];
  const taken = w.traffic.occupied[id];
  const dead = w.dead.has(id);
  const route = w.routes[id] ?? [];
  const spare = w.backup(id);
  const waiting = w.queued().includes(id);
  const sensor = dead
    ? "Offline"
    : w.permits.has(id)
      ? "Online, inside a roadwork permit"
      : waiting
        ? "Online, holding a report until a route clears"
        : route.length
          ? "Online"
          : "Online, no route";
  return (
    <section className="inspector">
      <h2>
        <span className="mono">{label(id)}</span> {STREETS[b.street]},{" "}
        {b.side ? "south" : "north"} kerb, bay {b.k + 1}
      </h2>
      <dl>
        <dt>Street</dt>
        <dd>
          {w.traffic.closed.has(id)
            ? "Coned off for roadwork"
            : taken
              ? "Car parked"
              : "Empty"}
        </dd>
        <dt>Sign shows</dt>
        <dd className={`shown-${shown}`}>
          {shown === "unknown"
            ? "Unknown"
            : shown === "free"
              ? "Free"
              : "Taken"}
          {rep && (
            <span className="mono dim">
              {" "}
              · report {Math.round(w.t - rep.stamp)} s old
            </span>
          )}
        </dd>
        <dt>Sensor</dt>
        <dd>{sensor}</dd>
        <dt>Radio</dt>
        <dd>
          {dead
            ? "Silent"
            : taken
              ? "A parked car sits on this sensor and weakens every link it has"
              : "Clear"}
        </dd>
        <dt>Route</dt>
        <dd className="mono">
          {dead || route.length < 2 ? "–" : route.map(label).join(" → ")}
        </dd>
        <dt>Stored spare</dt>
        <dd className="mono">
          {spare.length > 1
            ? spare.map(label).join(" → ")
            : live.mode === "Reactive"
              ? "none (Reactive keeps no spare)"
              : "–"}
        </dd>
      </dl>
      {live.mode === "Full" && (
        <p className="note">
          StreetMesh trusts a free bay for {FREE_FRESH} s after its last report,
          then shows unknown rather than free.
        </p>
      )}
      <div className="actions">
        {dead ? (
          <button onClick={() => live.repair(id)}>Repair sensor</button>
        ) : (
          <button onClick={() => live.breakSensor(id)}>Break sensor</button>
        )}
        {taken ? (
          <button onClick={() => live.carLeaves(id)}>Car leaves</button>
        ) : (
          <button
            disabled={!w.traffic.free(id)}
            onClick={() => live.sendCar(id)}
          >
            Send a car
          </button>
        )}
        <button onClick={() => live.roadwork(id)}>Roadwork here</button>
      </div>
      <p className="dim small">Kerb {Math.floor(id / PER_SIDE) + 1} of 6</p>
    </section>
  );
}

// The panel when nothing is selected: how the mesh heals, in three lines, and
// the city-wide test of the problem statement: fail nodes, see what is still heard.
function CityPanel({
  view,
  onIncident,
}: {
  view: StreetView | null;
  onIncident: () => void;
}) {
  const [fail, setFail] = useState(0);
  if (!view) return null;
  const city = view.mesh;
  const s = city.stats;
  const X = (f: number) => (f / 50) * 280 + 30;
  const Y = (v: number) => 110 - v;
  const line = (k: "healing" | "frozen") =>
    city.curve.map((p) => `${X(p.failed)},${Y(p[k])}`).join(" ");
  return (
    <section className="inspector city">
      <h2>District experiment</h2>
      <div className="fail">
        <label htmlFor="fail">
          Knock out <b>{fail}%</b> of the city mesh
        </label>
        <input
          id="fail"
          type="range"
          min={0}
          max={50}
          step={5}
          value={fail}
          onChange={(e) => {
            setFail(+e.target.value);
            city.setFailure(+e.target.value / 100);
          }}
        />
        <div className="result">
          <span className="big">{Math.round(s.heard * 100)}%</span> of{" "}
          {s.sensors} sensors still heard
        </div>
      </div>
      <svg
        className="curve"
        viewBox="0 0 320 130"
        role="img"
        aria-label="Sensors heard as nodes fail, with and without healing"
      >
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line x1={30} x2={310} y1={Y(v)} y2={Y(v)} className="grid" />
            <text x={24} y={Y(v) + 3} className="tick" textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        {[0, 25, 50].map((f) => (
          <text
            key={f}
            x={X(f)}
            y={126}
            className="tick"
            textAnchor={f === 50 ? "end" : f === 0 ? "start" : "middle"}
          >
            {f === 50 ? "50% of nodes failed" : `${f}%`}
          </text>
        ))}
        <polyline points={line("frozen")} className="frozen" />
        <polyline points={line("healing")} className="healing" />
        <line x1={X(fail)} x2={X(fail)} y1={8} y2={110} className="now" />
        <circle cx={X(fail)} cy={Y(s.heard * 100)} r={4} className="dot" />
      </svg>
      <div className="keys">
        <span className="k-heal">With healing</span>
        <span className="k-frozen">Fixed routes</span>
      </div>
      <div className="try">
        <button className="primary" onClick={onIncident}>
          <Play size={14} /> Play the district incident
        </button>
      </div>
    </section>
  );
}
