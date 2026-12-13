import { useEffect, useMemo, useRef, useState } from "react";
import {
  Car as CarIcon,
  Info,
  Pause,
  Play,
  RotateCcw,
  Wrench,
  Zap,
} from "lucide-react";
import { Live, NAMES, type Metrics } from "./live";
import { StreetView, type Lens, type Pick } from "./view";
import { STREETS, bays, label, PER_SIDE } from "../../sim/street/mesh";
import { ScenarioSwitch } from "../shell/ScenarioSwitch";
import { demand } from "../../sim/street/world";
import { FREE_FRESH } from "../../sim/street/estimate";
import { strategies, type Strategy } from "../../sim/core";

type Tool = "inspect" | "break" | "repair";
const TOOLS: {
  id: Exclude<Tool, "inspect">;
  name: string;
  hint: string;
  icon: typeof Zap;
}[] = [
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
];
const LENSES: { id: Lens; name: string; hint: string }[] = [
  { id: "street", name: "City", hint: "The street as a driver sees it" },
  {
    id: "radio",
    name: "Network",
    hint: "Nearby radio links. Select a district bay to see its route.",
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
  `${STREETS[Math.floor(z / 2)]}, ${z % 2 ? "south" : "north"} side`;
const clock = (h: number) =>
  `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v)}%`);

// A number that rolls in when it changes: the eye catches which sign moved.
function Roll({ value }: { value: string }) {
  return (
    <span className="roll">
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
  const tipRef = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);
  const [tool, setTool] = useState<Tool>("inspect");
  const [popover, setPopover] = useState<{
    kind: "chaos" | "events";
    top: number;
    bottom: number;
    railTop: number;
  } | null>(null);
  const chaosOpen = popover?.kind === "chaos";
  const eventsOpen = popover?.kind === "events";
  const [districtFailures, setDistrictFailures] = useState(0);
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
    const insets = { left: 260, right: 10, top: 64, bottom: 10 };
    const layout = () => {
      insets.left = Math.min(260, innerWidth * 0.56);
      insets.top = innerWidth <= 900 ? 112 : 64;
      view.setInsets(insets);
    };
    layout();
    addEventListener("resize", layout);

    let last = performance.now() / 1000,
      lastUi = 0,
      raf = 0;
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
      view.hovered = view.pick(p.x, p.y, toolRef.current !== "inspect");
      canvas.style.cursor = view.hovered ? "pointer" : "grab";
      const tip = tipRef.current;
      if (tip) {
        const h = view.hovered;
        tip.textContent =
          h?.kind === "bay"
            ? (() => {
                const zone = Math.floor(h.id / PER_SIDE);
                const { free, unknown } = live.main.belief.kerb(
                  zone,
                  live.main.t,
                );
                return `${KERB_NAME(zone)} · ${free} available${unknown ? ` · ${unknown} unknown` : ""}`;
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
      const t = toolRef.current;
      const hit = view.pick(p.x, p.y, t !== "inspect");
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
      if (e.key === "Escape") {
        setPopover(null);
        setTool("inspect");
        select(null);
        return;
      }
      if (
        (e.target as HTMLElement).closest("button, input, select, summary, a")
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        live.playing = !live.playing;
      }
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
    if (t === "break") live.breakSensor(id);
    if (t === "repair") live.repair(id);
    select(p);
  }

  const w = live.main;
  const m = live.metrics(live.main);
  const r = live.metrics(live.other);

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

      <div className="overlay">
        <div className="tip" ref={tipRef} />
      </div>

      <ScenarioSwitch active="street" />

      <section className="rail" aria-label="Controls">
        <h2>Controls</h2>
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
        {lens === "radio" && (
          <p className="tool-guide">Select a district bay to see its route.</p>
        )}
        <hr />
        <div className="transport">
          <button
            className="icon"
            onClick={() => {
              live.dayRun = !live.dayRun;
              setTick((tick) => tick + 1);
            }}
            aria-label={
              live.dayRun ? "Pause day and night" : "Resume day and night"
            }
            title={live.dayRun ? "Pause day and night" : "Resume day and night"}
          >
            {live.dayRun ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            className="speed"
            title="Cycle simulation speed"
            aria-label={`Simulation speed ${live.speed}×, click to change`}
            onClick={() => {
              live.speed = live.speed === 8 ? 1 : live.speed * 2;
              setTick((tick) => tick + 1);
            }}
          >
            {live.speed}×
          </button>
          <Clock hour={w.hour} onHour={(h) => live.setHour(h)} />
        </div>
        <button
          className="chaos-trigger"
          aria-expanded={chaosOpen}
          aria-controls="street-chaos"
          onClick={(event) => {
            if (chaosOpen) setTool("inspect");
            setPopover(
              chaosOpen
                ? null
                : {
                    kind: "chaos",
                    ...anchor(event.currentTarget),
                  },
            );
          }}
        >
          <Zap size={16} /> Chaos
        </button>
        {tool !== "inspect" && (
          <p className="tool-guide" role="status">
            {TOOLS.find((item) => item.id === tool)?.hint}
          </p>
        )}
        {live.caption && (
          <div className="incident-status" role="status">
            {live.incidentStep && (
              <p className="dim small">
                Step {live.incidentStep.step} of {live.incidentStep.of} · next
                in {live.incidentStep.next} s
              </p>
            )}
            <p>{live.caption.text}</p>
            <button onClick={() => live.stopIncident()}>Stop incident</button>
          </div>
        )}
        <div className="stats">
          <h2>Stats</h2>
          <label
            className="pick"
            title="Which healing strategy runs this street"
          >
            <span>Routing strategy</span>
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
          <div className="metrics">
            <Metric
              name="Accuracy"
              info="Share of bays whose sign matches the street right now: free shown free, taken shown taken."
              v={pct(m.right)}
              vs={pct(r.right)}
              rival={NAMES[live.rivalMode]}
              good={m.right >= r.right}
            />
            <Metric
              name="False free"
              info="Bays taken for over 30 s that the sign still calls free. The worst error: it sends a driver to a full bay. Should stay 0."
              v={String(m.falseFree)}
              vs={String(r.falseFree)}
              rival={NAMES[live.rivalMode]}
              bad={m.falseFree > 0}
              good={m.falseFree === 0}
            />
            <Metric
              name="On time"
              info="Share of recent arrivals and departures that reached the sign within 30 s."
              v={pct(m.onTime)}
              vs={pct(r.onTime)}
              rival={NAMES[live.rivalMode]}
              good={(m.onTime ?? 0) >= (r.onTime ?? 0)}
            />
          </div>
        </div>
        <button
          className="events-trigger"
          aria-expanded={eventsOpen}
          aria-controls="street-events"
          onClick={(event) => {
            setTool("inspect");
            setPopover(
              eventsOpen
                ? null
                : {
                    kind: "events",
                    ...anchor(event.currentTarget),
                  },
            );
          }}
        >
          Recent events
        </button>
      </section>

      {selected && !popover && (
        <section className="controls-popover details" aria-label="Details">
          <h2>Details</h2>
          {selected.kind === "bay" &&
            (() => {
              const zone = Math.floor(selected.id / PER_SIDE);
              const { free, unknown } = w.belief.kerb(zone, w.t);
              return (
                <p className="kerb-summary">
                  {KERB_NAME(zone)} · {free} available
                  {unknown ? ` · ${unknown} unknown` : ""}
                </p>
              );
            })()}
          <Inspector live={live} selected={selected} />
          <button className="close" onClick={() => select(null)}>
            Close details
          </button>
        </section>
      )}

      {eventsOpen && (
        <section
          className="controls-popover feed"
          id="street-events"
          aria-label="Recent events"
          // Level with the top of the Controls panel, like the other popovers.
          style={{
            top: `${popover.railTop}px`,
            maxHeight: `calc(100% - ${popover.railTop + 10}px)`,
          }}
        >
          <h2>Recent events</h2>
          {live.feed.length === 0 ? (
            <p className="empty">Nothing yet.</p>
          ) : (
            <ol>
              {live.feed.slice(0, 20).map((e) => (
                <li key={e.id} className={`tone-${e.tone}`}>
                  <i aria-hidden="true" />
                  <b>{KIND[e.kind] ?? e.kind}</b>
                  <time>{mmss(e.t)}</time>
                  <span>{e.text}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {chaosOpen && (
        <section
          className="controls-popover"
          id="street-chaos"
          aria-label="Chaos tools"
          // Level with the top of the Controls panel, like the other popovers.
          style={{ top: `${popover.railTop}px` }}
        >
          <h2>Chaos tools</h2>
          {TOOLS.map((item) => {
            const pick = (
              <button
                key={item.id}
                aria-pressed={tool === item.id}
                onClick={() => {
                  setTool(tool === item.id ? "inspect" : item.id);
                  if (selected?.kind === "car") select(null);
                }}
              >
                <item.icon size={16} /> {item.name}
              </button>
            );
            if (item.id !== "repair") return pick;
            return (
              <div className="tool-row" key={item.id}>
                {pick}
                <button
                  className="all"
                  title="Bring back every broken sensor and pole"
                  onClick={() => {
                    // Both layers: the district sim's sites and the citywide mesh.
                    live.repair();
                    viewRef.current?.mesh.setFailure(0);
                    setDistrictFailures(0);
                    setTool("inspect");
                  }}
                >
                  All
                </button>
              </div>
            );
          })}
          <details>
            <summary>District experiment</summary>
            <CityPanel
              view={viewRef.current}
              onIncident={playIncident}
              fail={districtFailures}
              onFail={setDistrictFailures}
            />
          </details>
        </section>
      )}
    </div>
  );
}

/**
 * Where a rail button sits, in the coordinates the popovers are placed in
 * (the rail's positioned parent), plus the rail's own top edge.
 */
function anchor(button: HTMLElement) {
  const rail = button.closest(".rail") as HTMLElement;
  const origin = (rail.offsetParent ?? document.body).getBoundingClientRect();
  const b = button.getBoundingClientRect();
  return {
    top: b.top - origin.top,
    bottom: b.bottom - origin.top,
    railTop: rail.getBoundingClientRect().top - origin.top,
  };
}

function Metric(p: {
  name: string;
  info: string;
  v: string;
  vs: string;
  rival: string;
  good?: boolean;
  bad?: boolean;
}) {
  return (
    <div className={`metric ${p.bad ? "bad" : p.good ? "good" : ""}`}>
      <div className="metric-name">
        {p.name}
        <span className="info" tabIndex={0} title={p.info} aria-label={p.info}>
          <Info size={12} />
        </span>
      </div>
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
      ? "Roadwork zone"
      : waiting
        ? "Queued"
        : !route.length
          ? "No route"
          : taken
            ? "Online · weak signal"
            : "Online";
  return (
    <section className="inspector">
      <h2>
        <span className="mono">{label(id)}</span> {STREETS[b.street]},{" "}
        {b.side ? "south" : "north"} side, bay {b.k + 1}
      </h2>
      <dl>
        <dt>Occupancy</dt>
        <dd>
          {w.traffic.closed.has(id) ? "Closed" : taken ? "Occupied" : "Vacant"}
        </dd>
        <dt>Display</dt>
        <dd className={`shown-${shown}`}>
          {shown === "unknown"
            ? "Unknown"
            : shown === "free"
              ? "Available"
              : "Occupied"}
          {rep && (
            <span className="mono dim">
              {" "}
              · {Math.round(w.t - rep.stamp)} s ago
            </span>
          )}
        </dd>
        <dt>Status</dt>
        <dd>{sensor}</dd>
        <dt title="The hops this sensor's report takes to a gateway">Route</dt>
        <dd className="mono">
          {dead || route.length < 2 ? "–" : route.map(label).join(" → ")}
        </dd>
        <dt title="A second path kept ready, so the sensor can switch at once if the first breaks">
          Backup
        </dt>
        <dd className="mono">
          {spare.length > 1
            ? spare.map(label).join(" → ")
            : live.mode === "Reactive"
              ? "None"
              : "–"}
        </dd>
      </dl>
      {live.mode === "Full" && (
        <p className="note">
          Without a report for {FREE_FRESH} s, the display shows Unknown, never
          Available.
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
            {/* Say why the button is off: a car already heading here, or roadwork. */}
            {w.traffic.closed.has(id)
              ? "Bay closed"
              : w.traffic.reserved[id] !== null
                ? "Car on its way"
                : "Send a car"}
          </button>
        )}
      </div>
    </section>
  );
}

// Compare citywide reachability as the number of failed nodes increases.
function CityPanel({
  view,
  onIncident,
  fail,
  onFail,
}: {
  view: StreetView | null;
  onIncident: () => void;
  fail: number;
  onFail: (percent: number) => void;
}) {
  if (!view) return null;
  const city = view.mesh;
  const s = city.stats;
  const X = (f: number) => (f / 50) * 280 + 30;
  const Y = (v: number) => 110 - v;
  const line = (k: "healing" | "frozen") =>
    city.curve.map((p) => `${X(p.failed)},${Y(p[k])}`).join(" ");
  return (
    <section className="inspector city">
      <p className="note">
        Citywide reachability. Parking sign stats measure the central district.
      </p>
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
            onFail(+e.target.value);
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
