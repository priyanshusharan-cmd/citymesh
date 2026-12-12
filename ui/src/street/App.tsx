import { useEffect, useMemo, useRef, useState } from "react";
import {
  Car as CarIcon,
  Construction,
  LocateFixed,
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
    id: "park",
    name: "Send car",
    hint: "Click a free bay: a car drives in and parks there",
    icon: CarIcon,
  },
  {
    id: "break",
    name: "Break",
    hint: "Click a bay to kill its sensor",
    icon: Zap,
  },
  {
    id: "roadwork",
    name: "Roadwork",
    hint: "Click a bay: permit now, digging across six bays in 20 s",
    icon: Construction,
  },
  {
    id: "repair",
    name: "Repair",
    hint: "Click a bay to bring its sensor back",
    icon: Wrench,
  },
];
const LENSES: { id: Lens; name: string }[] = [
  { id: "street", name: "Street" },
  { id: "radio", name: "Radio" },
  { id: "signs", name: "Signs vs street" },
];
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
    const insets = { left: 84, right: 352, top: 64, bottom: 168 };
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
            ? label(h.id)
            : h?.kind === "car"
              ? `Car ${h.id}`
              : "";
        tip.style.opacity = h ? "1" : "0";
        tip.style.transform = `translate(${p.x + 14}px, ${p.y + 12}px)`;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const p = rel(e);
      const moved = Math.hypot(p.x - down.x, p.y - down.y);
      down = null;
      if (moved > 5) return;
      act(view.pick(p.x, p.y));
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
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
        {kerbs.map((k, z) => (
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
          <strong>StreetMesh</strong>
          <nav className="scenario-switch" aria-label="City scenario">
            <a href="#water">Water · HydraMesh</a>
            <a href="#street" aria-current="page">
              Parking · StreetMesh
            </a>
          </nav>
          <span>Commercial St, Bengaluru · synthetic model</span>
        </div>
        <div className="seg" role="radiogroup" aria-label="Network strategy">
          {strategies.map((s: Strategy) => (
            <button
              key={s}
              role="radio"
              aria-checked={live.mode === s}
              className={live.mode === s ? "on" : ""}
              onClick={() => live.setMode(s)}
            >
              {NAMES[s]}
            </button>
          ))}
        </div>
        <div className="seg" role="radiogroup" aria-label="Lens">
          {LENSES.map((l) => (
            <button
              key={l.id}
              role="radio"
              aria-checked={lens === l.id}
              className={lens === l.id ? "on" : ""}
              onClick={() => setLens(l.id)}
            >
              {l.name}
            </button>
          ))}
        </div>
      </header>

      <nav className="rail" aria-label="Tools">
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
          <span>Reset view</span>
        </button>
      </nav>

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
        <Inspector live={live} selected={selected} />
        <section className="feed">
          <h2>Events</h2>
          {live.feed.length === 0 ? (
            <p className="empty">
              Nothing yet. Break a sensor, post roadwork or play the incident to
              see the network react.
            </p>
          ) : (
            <ol>
              {live.feed.slice(0, 40).map((e) => (
                <li key={e.id} className={`tone-${e.tone}`}>
                  <time>{mmss(e.t)}</time>
                  <b>{e.kind}</b>
                  <span>{e.text}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </aside>

      <footer className="dock">
        <div className="transport">
          <button
            className="icon"
            onClick={() => (live.playing = !live.playing)}
            aria-label={live.playing ? "Pause" : "Play"}
          >
            {live.playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <div className="seg small" role="radiogroup" aria-label="Speed">
            {[1, 2, 4, 8].map((s) => (
              <button
                key={s}
                className={live.speed === s ? "on" : ""}
                onClick={() => (live.speed = s)}
              >
                {s}×
              </button>
            ))}
          </div>
          <Clock hour={w.hour} onHour={(h) => live.setHour(h)} />
          <label className="check">
            <input
              type="checkbox"
              checked={live.dayRun}
              onChange={(e) => (live.dayRun = e.target.checked)}
            />
            Run the clock
          </label>
          <button
            className="primary"
            onClick={() => {
              live.playIncident();
              viewRef.current?.focusStreet(0);
              select({ kind: "bay", id: 7 });
            }}
          >
            Play incident
          </button>
        </div>
        <div className="metrics">
          <Metric
            name="Signs right"
            unit="of 96 bays"
            v={pct(m.right)}
            vs={pct(r.right)}
            rival={NAMES[live.rivalMode]}
            good={m.right >= r.right}
          />
          <Metric
            name="Full bays shown free"
            unit="taken over 30 s"
            v={String(m.falseFree)}
            vs={String(r.falseFree)}
            rival={NAMES[live.rivalMode]}
            bad={m.falseFree > 0}
            good={m.falseFree === 0}
          />
          <Metric
            name="Changes on the sign"
            unit="within 30 s, last 2 min"
            v={pct(m.onTime)}
            vs={pct(r.onTime)}
            rival={NAMES[live.rivalMode]}
            good={(m.onTime ?? 0) >= (r.onTime ?? 0)}
          />
          <Metric
            name="Drivers circling"
            unit="looking for a bay now"
            v={String(m.circling)}
            vs={String(r.circling)}
            rival={NAMES[live.rivalMode]}
          />
          <Metric
            name="Radio load"
            unit="kB per minute"
            v={(m.load / 1000).toFixed(1)}
            vs={(r.load / 1000).toFixed(1)}
            rival={NAMES[live.rivalMode]}
          />
        </div>
      </footer>
    </div>
  );
}

function Metric(p: {
  name: string;
  unit: string;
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
      <div className="metric-unit">{p.unit}</div>
      <div className="metric-vs">
        {p.rival} <b>{p.vs}</b>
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
  if (!selected)
    return (
      <section className="inspector">
        <h2>Inspector</h2>
        <p className="empty">
          Click a bay or a car. The tools on the left change what a click does.
        </p>
        <ul className="legend">
          <li>
            <i style={{ background: "var(--cyan)" }} />
            Sensor online, route to a lamp-post gateway
          </li>
          <li>
            <i style={{ background: "var(--amber)" }} />
            Holding a report, or under a roadwork permit
          </li>
          <li>
            <i style={{ background: "var(--red)" }} />
            Sensor dead or cut off
          </li>
          <li>
            <i className="ring" />
            Driver circling: a sign sent them to a full kerb
          </li>
        </ul>
        <p className="note">
          Radio hops are drawn at {Math.round(220)} ms or slower so the eye can
          follow them; timing in the numbers is real.
        </p>
      </section>
    );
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
