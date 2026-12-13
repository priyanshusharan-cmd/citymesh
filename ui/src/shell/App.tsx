import Inspector from "../water/Inspector";
import { useEffect, useState, useRef, useMemo } from "react";
import {
  Activity,
  ChevronRight,
  ChevronLeft,
  Compass,
  FlaskConical,
  GitCompareArrows,
  Layers,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Scan,
  Settings2,
  Wrench,
  X,
  Download,
  Focus,
  Undo2,
  Unplug,
  Droplet,
  Zap,
  MoreHorizontal,
} from "lucide-react";
import {
  city,
  patterns,
  losses,
  sensors,
  corridors,
  nameOf,
  type Pattern,
  type Action,
  type Sample,
  type Run,
} from "../../sim/model";
import { water } from "../../sim/water";
const stats = water.stats;
import { strategyLabel, archive, pct, seconds, save, csv, label } from "./data";
import { ScenarioSwitch } from "./ScenarioSwitch";
import CityView, { type Lens } from "../water/City";
import Spawn from "./worker?worker&inline";
import "./style.css";
import Lab from "./Lab";
import { Response, brushAction, useResponse, type Brush } from "./Live";
import "./live.css";
import "./controls.css";
const panels = [
  "Control Room",
  "Failure Studio",
  "Twin Graph",
  "Algorithm Arena",
  "Investigation",
  "Restoration",
  "Research Lab",
] as const;
const icons = [
  Radio,
  Settings2,
  Layers,
  GitCompareArrows,
  Activity,
  Wrench,
  FlaskConical,
];
const lenses: Lens[] = ["Radio", "Pipes", "Twin", "Risk", "Blind"];
// Plain names for the routing strategies, matching StreetMesh's wording.
const NAMES: Record<string, string> = {
  Reactive: "Basic reroute",
  Disjoint: "One spare route",
  Diverse: "Spare on another street",
  Full: "HydraMesh",
};
const CHAOS: { id: Brush; name: string; icon: typeof Zap }[] = [
  { id: "Break", name: "Break node", icon: Unplug },
  { id: "Leak", name: "Leak here", icon: Droplet },
  { id: "Repair", name: "Repair node", icon: Wrench },
];
type Pop = {
  kind: "chaos" | "events" | "more";
  top: number;
  bottom: number;
  railTop: number;
};
/**
 * Where a Controls button sits, in the coordinates the popovers are placed in
 * (the panel's positioned parent), plus the panel's own top edge.
 */
function anchor(button: HTMLElement) {
  const rail = button.closest(".hm-rail") as HTMLElement;
  const origin = (rail.offsetParent ?? document.body).getBoundingClientRect();
  const b = button.getBoundingClientRect();
  return {
    top: b.top - origin.top,
    bottom: b.bottom - origin.top,
    railTop: rail.getBoundingClientRect().top - origin.top,
  };
}
export default function App() {
  const [runs, setRuns] = useState<Run[]>(archive.runs);
  const [samples, setSamples] = useState<Sample[]>(archive.samples);
  const [mode, setMode] = useState(3),
    [panel, setPanel] = useState(0),
    [index, setIndex] = useState(0);
  const [selected, select] = useState(35),
    [lens, setLens] = useState<Lens>("Radio"),
    [split, setSplit] = useState(3);
  const [reset, setReset] = useState(0),
    [focus, setFocus] = useState<number>(),
    [region, setRegion] = useState(false);
  const [loss, setLoss] = useState(30),
    [pattern, setPattern] = useState<Pattern>("Scattered"),
    [zone, setZone] = useState(1);
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState("");
  const [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1),
    [drawer, show] = useState(false);
  const [pop, setPop] = useState<Pop | null>(null),
    [details, setDetails] = useState(false);
  const [advice, setAdvice] = useState<{ id: number; gain: number }[]>([]);
  const [seedInput, setSeed] = useState(42),
    [reduce, reduced] = useState(
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  const worker = useRef<Worker | null>(null);
  const [tool, choose] = useState<Brush>("Inspect");
  const [follow, setFollow] = useState<number>();
  const run = runs[mode],
    seed = run.seed,
    frames = run.frames,
    frame = frames[index],
    metrics = stats(frame);
  const c = useMemo(() => water.mesh(seed) as ReturnType<typeof city>, [seed]);
  const isGateway = selected >= 120,
    offline = frame.down.includes(selected);
  const stop = () => setPlaying(false);
  const response = useResponse(frame, panel !== 6, reduce, playing ? speed : 1);
  function jump(i: number) {
    setFollow(undefined);
    setIndex(i);
    select(frames[i].action.source);
    if (panel !== 2)
      setLens(
        frames[i].alarm?.type === "Inferred" && panel !== 3 ? "Twin" : "Radio",
      );
    setAdvice([]);
    setFocus(undefined);
    stop();
  }
  function job(data: object, at?: number) {
    if (__SHARE__ || busy) return;
    setBusy(true);
    setProgress(0);
    setError("");
    stop();
    try {
      const w = (worker.current ??= new Spawn());
      w.onmessage = ({ data: d }) => {
        if (d.progress !== undefined) {
          setProgress(d.progress);
          return;
        }
        if (d.error) setError(d.error);
        if (d.advice) setAdvice(d.advice);
        if (d.samples) setSamples(d.samples);
        if (d.runs) {
          const i = at ?? d.runs[0].frames.length - 1;
          setRuns(d.runs);
          setIndex(i);
          setAdvice([]);
          setSeed(d.runs[0].seed);
          const event = d.runs[0].frames[i].action as Action;
          setFollow(
            i && event.ids.length < 15
              ? event.kind === "trench" || event.kind === "leak"
                ? event.source
                : event.ids[0]
              : undefined,
          );
          if (d.runs[mode].frames[i].alarm?.type === "Inferred")
            setLens("Twin");
          else if (panel !== 2) setLens("Radio");
          if (at === 1) select(d.runs[0].frames[1].action.source);
        }
        setBusy(false);
      };
      w.onerror = (e) => {
        setError(
          e.message ||
            "Worker failed to start. Open the local build in Chrome.",
        );
        setBusy(false);
        worker.current = null;
        w.terminate();
      };
      w.postMessage({ seed, actions: [], ...data });
    } catch (e) {
      setBusy(false);
      setError(String(e));
    }
  }
  function act(
    kind: Action["kind"],
    ids: number[] = [],
    source = isGateway ? 35 : selected,
    seconds?: number,
  ) {
    setRegion(false);
    select(source);
    setFocus(undefined);
    setError("");
    const actions = frames.slice(1, index + 1).map((f) => f.action);
    job({ actions: [...actions, { kind, ids, source, seconds }] });
  }
  function switchPanel(i: number) {
    setPop(null);
    choose("Inspect");
    setPanel(i);
    show(true);
    setRegion(false);
    stop();
    if (i === 2) setLens("Twin");
    if (i === 3) setLens("Radio");
    if (i === 4 && frame.alarm?.type === "Inferred") setLens("Twin");
  }
  function replay() {
    if (busy) return;
    setFollow(undefined);
    choose("Inspect");
    setRuns(archive.runs);
    setIndex(0);
    setMode(3);
    select(35);
    setSeed(42);
    setFocus(undefined);
    setAdvice([]);
    setLens("Radio");
    setRegion(false);
    setReset((v) => v + 1);
    stop();
  }
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (index < frames.length - 1) {
        const next = frames[index + 1];
        setIndex(index + 1);
        select(next.action.source);
        setAdvice([]);
        setLens(next.alarm?.type === "Inferred" ? "Twin" : "Radio");
      } else stop();
    }, 2800 / speed);
    return () => clearTimeout(id);
  }, [playing, index, speed, frames]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPop(null);
        setDetails(false);
        choose("Inspect");
        setRegion(false);
        setFocus(undefined);
        show(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const path =
    selected === frame.action.source
      ? frame.active
      : (frame.routes[selected] ?? []);
  const second =
    panel === 3 && index > 0
      ? frames[index - 1].backup[selected]
      : panel === 2
        ? frame.backup[selected]
        : undefined;
  const alarm = frame.alarm;
  const go = (n: number[]) => {
    if (region) {
      act("cut", n);
      show(true);
      return;
    }
    select(n[0]);
    setFocus(undefined);
    setPop(null);
    setDetails(true);
  };
  function mapPick(ids: number[]) {
    if (region || tool === "Inspect" || __SHARE__) {
      go(ids);
      return;
    }
    if (busy) return;
    const id = ids[0],
      result = brushAction(tool, id, frame);
    if (typeof result === "string") {
      setError(result);
      return;
    }
    if (!result) return;
    // If a relay is cut, follow an upstream sensor that was actually using it.
    const affected = sensors.filter((n) =>
      frame.routes[n].slice(1).includes(id),
    );
    const source =
      tool === "Break" && affected.length
        ? affected.includes(selected)
          ? selected
          : affected.sort(
              (a, b) => frame.routes[b].length - frame.routes[a].length,
            )[0]
        : id;
    act(result.kind, result.ids, source);
  }
  const selector = (
    <div className="selectLine">
      <select
        aria-label="Choose sensor"
        value={selected}
        onChange={(e) => go([+e.target.value])}
      >
        {c.sites.map((s) => (
          <option key={s.id} value={s.id}>
            {nameOf(s.id)} · {s.zone >= 0 ? corridors[s.zone] : ""}
          </option>
        ))}
      </select>
      <button
        title="Focus selected node"
        onClick={() => setFocus(focus === selected ? undefined : selected)}
      >
        <Focus size={17} />
      </button>
    </div>
  );
  const events = (
    <div className="log">
      {frame.events.map((e, i) => (
        <div key={i}>
          <time>{e.t.toFixed(3)} s</time>
          <b>{e.kind}</b>
          <p>{e.text}</p>
          {e.path && <small>{e.path.map(nameOf).join(" → ")}</small>}
        </div>
      ))}
    </div>
  );
  const lensControls = (
    <div className="choices">
      {lenses.map((l) => (
        <button
          key={l}
          className={l === lens ? "on" : ""}
          onClick={() => setLens(l)}
        >
          {l}
        </button>
      ))}
    </div>
  );
  const condition = (
    <>
      <select
        aria-label="Failure distribution"
        value={pattern}
        onChange={(e) => setPattern(e.target.value as Pattern)}
      >
        {patterns.map((p) => (
          <option key={p}>{p}</option>
        ))}
      </select>
      <label>
        Node loss <strong>{loss}%</strong>
      </label>
      <input
        type="range"
        min="0"
        max="50"
        step="5"
        value={loss}
        onChange={(e) => setLoss(+e.target.value)}
      />
    </>
  );
  return (
    <main className="workspace">
      <CityView
        city={c}
        frame={frame}
        lens={lens}
        split={split}
        selected={selected}
        region={region}
        route={
          response.event &&
          ["Outage", "ACK timeout", "Shared loss"].includes(response.event.kind)
            ? (response.event.path ?? frames[index - 1]?.routes[selected])
            : path
        }
        second={second}
        reset={reset}
        reduce={reduce}
        focus={focus}
        follow={follow}
        highlight={!!response.event}
        glide={tool === "Inspect" && !region}
        onPick={mapPick}
      />
      <ScenarioSwitch />
      <section className="hm-rail" aria-label="Controls">
        <h2>Controls</h2>
        <div className="hm-row">
          <div className="hm-seg" role="radiogroup" aria-label="What to show">
            {(["Radio", "Pipes"] as const).map((l) => (
              <button
                key={l}
                role="radio"
                aria-checked={lens === l}
                className={lens === l ? "on" : ""}
                onClick={() => setLens(l)}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            className="hm-icon"
            title="Reset camera"
            aria-label="Reset camera"
            onClick={() => {
              setFocus(undefined);
              setFollow(undefined);
              setReset((v) => v + 1);
            }}
          >
            <Compass size={16} />
          </button>
        </div>
        <div className="hm-timeline">
          <button
            title={playing ? "Pause" : "Play"}
            onClick={() => {
              if (index === frames.length - 1 && !playing) jump(0);
              setPlaying(!playing);
            }}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <button
            title="Playback speed"
            onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)}
          >
            {speed}×
          </button>
          <button
            title="Previous event"
            disabled={!index}
            onClick={() => jump(index - 1)}
          >
            <ChevronLeft />
          </button>
          <div className="stops">
            {frames.map((f, i) => (
              <button
                key={i}
                className={i === index ? "on" : ""}
                onClick={() => jump(i)}
              >
                {label(f)}
                <small>{f.t}s</small>
              </button>
            ))}
          </div>
          <button
            title="Next event"
            disabled={index === frames.length - 1}
            onClick={() => jump(index + 1)}
          >
            <ChevronRight />
          </button>
          <button
            disabled={busy}
            title="Restore judge timeline"
            onClick={replay}
          >
            <RotateCcw />
          </button>
        </div>
        {!__SHARE__ && (
          <button
            className="hm-chaos"
            aria-expanded={pop?.kind === "chaos"}
            onClick={(e) => {
              if (pop?.kind === "chaos") choose("Inspect");
              setPop(
                pop?.kind === "chaos"
                  ? null
                  : { kind: "chaos", ...anchor(e.currentTarget) },
              );
            }}
          >
            <Zap size={16} /> Chaos
          </button>
        )}
        <hr />
        <p className="hm-state">
          <b>Stats</b> · {busy && "Computing… "}
          {frame.down.length
            ? frame.down.length +
              (frame.down.length === 1 ? " node offline" : " nodes offline")
            : "Network online"}
        </p>
        {alarm && (
          <button className="hm-alarm" onClick={() => switchPanel(4)}>
            {alarm.type}
            {alarm.location !== null ? " · " + nameOf(alarm.location) : ""}{" "}
            {seconds(alarm.delay)}
            <ChevronRight size={14} />
          </button>
        )}
        <label className="hm-label" htmlFor="hm-strategy">
          Routing strategy
        </label>
        <select
          id="hm-strategy"
          value={mode}
          onChange={(e) => setMode(+e.target.value)}
        >
          {runs.map((r, i) => (
            <option key={r.mode} value={i}>
              {NAMES[r.mode] ?? strategyLabel(r.mode)}
            </option>
          ))}
        </select>
        {(() => {
          // Each card compares with the other side: HydraMesh vs basic reroute.
          const other = runs.findIndex((r) =>
            run.mode === "Full" ? r.mode === "Reactive" : r.mode === "Full",
          );
          const rival = other >= 0 ? stats(runs[other].frames[index]) : null;
          const name = other >= 0 ? NAMES[runs[other].mode] : "";
          return (
            [
              [
                "On time",
                pct(metrics.awareness),
                rival && pct(rival.awareness),
              ],
              ["Watched", pct(metrics.coverage), rival && pct(rival.coverage)],
              ["Missed", metrics.missed, rival?.missed],
            ] as const
          ).map(([k, v, r]) => (
            <div className="hm-metric" key={k}>
              <span>{k}</span>
              <b>{v}</b>
              {r !== null && r !== undefined && (
                <small>
                  {name}: <b>{r}</b>
                </small>
              )}
            </div>
          ));
        })()}
        <button
          className="hm-wide"
          aria-expanded={pop?.kind === "events"}
          onClick={(e) =>
            setPop(
              pop?.kind === "events"
                ? null
                : { kind: "events", ...anchor(e.currentTarget) },
            )
          }
        >
          Recent events
        </button>
        <button
          className="hm-wide"
          aria-expanded={pop?.kind === "more"}
          onClick={(e) =>
            setPop(
              pop?.kind === "more"
                ? null
                : { kind: "more", ...anchor(e.currentTarget) },
            )
          }
        >
          <MoreHorizontal size={16} /> More tools
        </button>
      </section>

      {pop?.kind === "chaos" && (
        <section
          className="hm-pop"
          aria-label="Chaos tools"
          style={{ top: `min(${pop.top}px, calc(100% - 300px))` }}
        >
          <h2>Chaos tools</h2>
          {CHAOS.map((item) => {
            const pick = (
              <button
                key={item.id}
                aria-pressed={tool === item.id}
                className={tool === item.id ? "on" : ""}
                disabled={busy}
                onClick={() => {
                  choose(tool === item.id ? "Inspect" : item.id);
                  setError("");
                  stop();
                }}
              >
                <item.icon size={16} /> {item.name}
              </button>
            );
            if (item.id !== "Repair") return pick;
            return (
              <div className="hm-tool-row" key={item.id}>
                {pick}
                <button
                  className="hm-all"
                  title="Bring back every broken, fading or permit-held node"
                  disabled={busy}
                  onClick={() => {
                    choose("Inspect");
                    act("restore", [
                      ...new Set([
                        ...frame.down,
                        ...frame.fading,
                        ...frame.permits,
                      ]),
                    ]);
                  }}
                >
                  All
                </button>
              </div>
            );
          })}
          <button disabled={!index || busy} onClick={() => jump(index - 1)}>
            <Undo2 size={16} /> Undo last event
          </button>
          <p className="hm-hint">
            {tool === "Inspect"
              ? "Pick a tool, then click a sensor on the map."
              : tool === "Repair"
                ? "Click a red sensor to bring it back."
                : "Click any sensor to " +
                  (tool === "Break" ? "knock it out" : "start a leak there") +
                  ", and watch the mesh reroute."}
          </p>
          <button className="hm-link" onClick={() => switchPanel(1)}>
            More failure types <ChevronRight size={14} />
          </button>
        </section>
      )}

      {pop?.kind === "events" && (
        <section
          className="hm-pop hm-feed"
          aria-label="Recent events"
          // Bottom-aligned with its button, so a long list grows upward and
          // scrolls instead of running off the screen.
          style={{
            bottom: `calc(100% - ${pop.bottom}px)`,
            maxHeight: `${pop.bottom - pop.railTop}px`,
          }}
        >
          <h2>Recent events</h2>
          {(() => {
            const list = frames
              .slice(0, index + 1)
              .flatMap((f) => f.events)
              .reverse()
              .slice(0, 20);
            return list.length ? (
              <ol>
                {list.map((e, i) => (
                  <li key={i}>
                    <b>{e.kind}</b>
                    <time>{e.t.toFixed(1)} s</time>
                    <span>{e.text}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="hm-hint">Nothing yet.</p>
            );
          })()}
          <button className="hm-link" onClick={() => switchPanel(4)}>
            Full event log <ChevronRight size={14} />
          </button>
        </section>
      )}

      {pop?.kind === "more" && (
        <section
          className="hm-pop"
          aria-label="More tools"
          style={{
            bottom: `calc(100% - ${pop.bottom}px)`,
            maxHeight: `${pop.bottom - pop.railTop}px`,
          }}
        >
          <h2>More tools</h2>
          {panels.map((name, i) => {
            if (i === 0 || (__SHARE__ && [1, 5].includes(i))) return null;
            const Icon = icons[i];
            return (
              <button key={name} onClick={() => switchPanel(i)}>
                <Icon size={16} /> {name}
              </button>
            );
          })}
        </section>
      )}

      {details && !pop && (
        <section className="hm-pop hm-details" aria-label="Details">
          <h2>Details</h2>
          {selector}
          <dl>
            <dt>Status</dt>
            <dd>
              {offline
                ? "Offline"
                : isGateway
                  ? "Gateway"
                  : !path.length
                    ? "Isolated"
                    : frame.fading.includes(selected)
                      ? "Degraded"
                      : "Online"}
            </dd>
            {!isGateway && (
              <>
                <dt>Pressure</dt>
                <dd>
                  {offline
                    ? "Offline"
                    : frame.pressure[selected].toFixed(3) + " bar"}
                </dd>
                <dt>Neighbours</dt>
                <dd>
                  {
                    c.radio[selected].filter((i) => !frame.down.includes(i))
                      .length
                  }
                </dd>
                <dt>Queued</dt>
                <dd>{frame.buffer.filter((i) => i === selected).length}</dd>
              </>
            )}
          </dl>
          <h3>Packet route</h3>
          <p className="hm-route">
            {path.map(nameOf).join(" → ") || "No route"}
          </p>
          <details>
            <summary>Node history</summary>
            <p>
              {frames
                .slice(0, index + 1)
                .filter((f) => f.action.ids.includes(selected))
                .map((f) => f.t + " s · " + label(f))
                .join(" / ") || "No changes to this relay."}
            </p>
          </details>
          <button className="hm-close" onClick={() => setDetails(false)}>
            Close details
          </button>
        </section>
      )}
      {response.event && (
        <Response
          event={response.event}
          count={response.count}
          i={response.i}
          inspect={() => switchPanel(4)}
        />
      )}
      {drawer && (
        <aside className={panel === 6 ? "wide" : ""}>
          <div className="panelTitle">
            <h2>{panels[panel]}</h2>
            <button title="Collapse panel" onClick={() => show(false)}>
              <X size={17} />
            </button>
          </div>
          <div className="inside">
            {panel === 1 && (
              <fieldset disabled={busy}>
                <p>
                  Pick a relay or drag a region. Changing a past frame creates a
                  new timeline from that point.
                </p>
                {selector}
                <div className="grid">
                  <button
                    onClick={() => act(offline ? "restore" : "cut", [selected])}
                  >
                    {offline ? "Restore" : "Disable"} {nameOf(selected)}
                  </button>
                  <button disabled={isGateway} onClick={() => act("leak")}>
                    Leak here
                  </button>
                  <button onClick={() => act("fade", [selected])}>
                    Fade link
                  </button>
                  <button
                    disabled={isGateway}
                    onClick={() => act("trench", c.radio[selected])}
                  >
                    Isolate + leak
                  </button>
                </div>
                <button
                  className={region ? "primary" : "row"}
                  onClick={() => {
                    setRegion(!region);
                    if (innerWidth < 740) show(false);
                  }}
                >
                  {region ? "Cancel drawing" : "Draw outage region"}
                  <Scan size={16} />
                </button>
                <h4>Street works</h4>
                <select
                  aria-label="Street corridor"
                  value={zone}
                  onChange={(e) => setZone(+e.target.value)}
                >
                  {corridors.map((v, i) => (
                    <option key={v} value={i}>
                      {v} corridor
                    </option>
                  ))}
                </select>
                <div className="grid">
                  {(["permit", "cut", "trench"] as const).map((kind, i) => (
                    <button
                      key={kind}
                      onClick={() =>
                        act(
                          kind,
                          sensors.filter((n) => c.sites[n].zone === zone),
                          kind === "trench" ? zone * 24 + 11 : undefined,
                        )
                      }
                    >
                      {["Post permit", "Cut street", "Dig + leak"][i]}
                    </button>
                  ))}
                  <button onClick={() => act("dip")}>Demand dip</button>
                </div>
                <h4>Stress test</h4>
                {condition}
                <button
                  className="row"
                  onClick={() => act("cut", losses(c, seed, pattern, loss))}
                >
                  Apply {loss}% loss pattern
                </button>
                <div className="grid">
                  <button onClick={() => act("cut", [120, 121])}>
                    Cut gateways
                  </button>
                  <button onClick={() => act("wait", [], undefined, 600)}>
                    Wait 10 min
                  </button>
                </div>
                <button
                  className="primary"
                  onClick={() =>
                    act("restore", [
                      ...new Set([
                        ...frame.down,
                        ...frame.fading,
                        ...frame.permits,
                      ]),
                    ])
                  }
                >
                  Restore all
                </button>
                <label>New topology seed</label>
                <input
                  type="number"
                  value={seedInput}
                  onChange={(e) => setSeed(+e.target.value)}
                />
                <button
                  className="row"
                  onClick={() => {
                    job({ seed: Math.trunc(seedInput) });
                    select(35);
                  }}
                >
                  Start clean run <RotateCcw size={15} />
                </button>
              </fieldset>
            )}
            {panel === 2 && (
              <>
                {selector}
                {lensControls}
                <label>
                  Layer separation <b>{split}</b>
                </label>
                <input
                  type="range"
                  disabled={lens !== "Twin"}
                  min="1"
                  max="10"
                  step=".25"
                  value={split}
                  onChange={(e) => setSplit(+e.target.value)}
                />
                <p>
                  {
                    {
                      Twin: "Vertical lines join each radio relay to its pressure sensor.",
                      Radio:
                        "Cyan shows the selected route. Amber shows a reserved spare.",
                      Pipes:
                        "Pressure evidence is highlighted in amber beneath the street.",
                      Risk: "Colour groups show the five street corridors. Red marks failed devices.",
                      Blind:
                        "Magenta marks sites with no connected sensor here or one pipe edge away.",
                    }[lens]
                  }
                </p>
                <h4>Radio neighbours</h4>
                <div className="choices">
                  {c.radio[selected].map((n) => (
                    <button key={n} onClick={() => go([n])}>
                      {nameOf(n)} {frame.down.includes(n) ? "×" : ""}
                    </button>
                  ))}
                </div>
                <h4>Pipe neighbours</h4>
                <p>{c.pipes[selected]?.map(nameOf).join(", ") || "Gateway"}</p>
                <h4>Route decision</h4>
                <p>
                  Primary ·{" "}
                  {frame.routes[selected]?.length
                    ? frame.routes[selected].length - 1 + " hops"
                    : "Unavailable"}
                </p>
                <p>
                  Spare ·{" "}
                  {frame.backup[selected]?.length
                    ? frame.backup[selected].length -
                      1 +
                      " hops · " +
                      new Set(
                        frame.backup[selected]
                          .slice(1, -1)
                          .filter((id) =>
                            frame.routes[selected]
                              .slice(1, -1)
                              .some(
                                (u) => c.sites[u].zone === c.sites[id].zone,
                              ),
                          )
                          .map((id) => c.sites[id].zone),
                      ).size +
                      " shared corridors"
                    : "Unavailable"}
                </p>
                <h4>Reserved path</h4>
                <p>
                  {frame.backup[selected]?.map(nameOf).join(" → ") ||
                    "None available"}
                </p>
                <h4>Recurring outage groups</h4>
                {frame.learned.length ? (
                  frame.learned.map((g, i) => (
                    <p key={i}>{g.map(nameOf).join(", ")}</p>
                  ))
                ) : (
                  <p>No repeated group observed yet.</p>
                )}
              </>
            )}
            {panel === 3 && (
              <>
                <p>
                  Same seed, same events. Choose a strategy to see its route on
                  the city. Amber shows its pre-event spare.
                </p>
                {runs.map((r, i) => {
                  const f = r.frames[index],
                    s = stats(f);
                  return (
                    <button
                      key={strategyLabel(r.mode)}
                      className={"comparison " + (i === mode ? "on" : "")}
                      onClick={() => setMode(i)}
                    >
                      <b>{strategyLabel(r.mode)}</b>
                      <strong>{pct(s.awareness)}</strong>
                      <span>
                        {f.alarm?.type ?? "No incident"} ·{" "}
                        {seconds(f.alarm?.delay ?? null)}
                      </span>
                      <small>{s.bytes.toLocaleString()} B</small>
                    </button>
                  );
                })}
                <h4>Counterfactual replay</h4>
                <p>
                  Awareness is cumulative. Timing is for the selected incident.
                  Replay another strategy to see where the same alert went.
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    jump(0);
                    setPlaying(true);
                  }}
                >
                  <Play size={16} />
                  Replay with {strategyLabel(run.mode)}
                </button>
                {events}
              </>
            )}
            {panel === 4 && (
              <>
                {alarm && (
                  <>
                    <Inspector
                      alarm={alarm}
                      pick={(id) => {
                        select(id);
                        setFocus(id);
                      }}
                    />
                    {alarm.fit !== undefined && (
                      <p>
                        Squared residual {alarm.fit.toFixed(4)} bar². This
                        measures model fit. It is not a probability.
                      </p>
                    )}
                    <details>
                      <summary>Check simulation truth</summary>
                      <p>
                        {frame.action.kind === "dip"
                          ? "Demand change only"
                          : "Leak at " + nameOf(frame.action.source)}{" "}
                        ·{" "}
                        {frame.trials.at(-1)?.ok
                          ? "Correct within 5 s"
                          : "No on-time match"}
                      </p>
                    </details>
                  </>
                )}
                <h4>Event log</h4>
                {events}
                <button
                  className="row"
                  onClick={() => save("hydramesh-run.json", run)}
                >
                  Export run <Download size={16} />
                </button>
                <button
                  className="row"
                  onClick={() =>
                    save(
                      "events.csv",
                      csv(
                        frames.flatMap((f) =>
                          f.events.map((e) => ({
                            t: e.t,
                            kind: e.kind,
                            text: e.text,
                            path: e.path?.join(" ") ?? "",
                          })),
                        ),
                      ),
                    )
                  }
                >
                  Event CSV <Download size={16} />
                </button>
              </>
            )}
            {panel === 5 && (
              <>
                <p>
                  Restore one device. Each candidate is evaluated against the
                  current topology using the same coverage rule.
                </p>
                <h3>{frame.watched.length} / 120 watched</h3>
                <button
                  className="primary"
                  disabled={busy || !frame.down.length}
                  onClick={() => job({ failed: frame.down })}
                >
                  {frame.down.length
                    ? "Rank " + frame.down.length + " repairs"
                    : "No repairs needed"}
                </button>
                {advice.map(({ id, gain }) => (
                  <div className="repair" key={id}>
                    <button
                      onClick={() => {
                        select(id);
                        setFocus(id);
                      }}
                    >
                      {nameOf(id)} · +{gain} sites
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => act("restore", [id])}
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </>
            )}
            {panel === 6 && (
              <Lab
                rows={samples}
                job={job}
                busy={busy}
                progress={progress}
                inspect={(s) => {
                  job(
                    {
                      seed: s.seed,
                      trial: { loss: s.loss, pattern: s.pattern },
                    },
                    1,
                  );
                  switchPanel(3);
                  setMode(3);
                }}
              />
            )}
          </div>
        </aside>
      )}
      {region && (
        <button className="notice" onClick={() => setRegion(false)}>
          Drag over the city to cut relays · Cancel
        </button>
      )}
      {error && (
        <button className="notice" onClick={() => setError("")}>
          {error}
        </button>
      )}
    </main>
  );
}
