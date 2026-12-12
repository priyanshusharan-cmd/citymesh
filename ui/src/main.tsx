import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef, useMemo } from "react";
import {
  Activity,
  ChevronRight,
  ChevronLeft,
  Compass,
  FlaskConical,
  GitCompareArrows,
  Layers,
  MapPin,
  Maximize2,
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
  ArrowUpRight,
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
} from "../sim/model";
import { water } from "../sim/water";
const stats = water.stats;
import {
  strategyLabel,
  archive,
  fmt,
  pct,
  seconds,
  save,
  csv,
  label,
} from "./data";
import CityView, { type Lens } from "./City";
import Spawn from "./worker?worker&inline";
import "./style.css";
import Lab from "./Lab";
import Story from "./Story";
import {
  MapActions,
  Response,
  brushAction,
  useResponse,
  type Brush,
} from "./Live";
import "./live.css";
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
function Mark() {
  return (
    <svg
      viewBox="0 0 42 42"
      width="39"
      height="39"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
    >
      <path d="M5 17 17 5q4-4 8 0l12 12M5 25l12 12q4 4 8 0l12-12M4 21h9l8-8 8 8h9M13 21l8 8 8-8" />
    </svg>
  );
}
function App() {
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
    [drawer, show] = useState(true);
  const [advice, setAdvice] = useState<{ id: number; gain: number }[]>([]);
  const [seedInput, setSeed] = useState(42),
    [reduce, reduced] = useState(
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  const [chapter, setChapter] = useState(0),
    [frozen, freeze] = useState(false),
    [generation, restart] = useState(0);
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
  const response = useResponse(
    frame,
    chapter < 0 && panel !== 6,
    reduce,
    playing ? speed : 1,
  );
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
    if (panel === 0) show(true);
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
  const stage = chapter >= 0;
  const recorded = archive.runs[chapter === 3 ? 1 : 3].frames;
  const still =
    recorded[chapter <= 1 ? 0 : chapter < 5 ? 1 : chapter < 8 ? 2 : 3];
  const storyLens: Lens = chapter === 6 ? "Twin" : "Radio";
  const storyRoute =
    chapter === 2 || chapter === 3
      ? recorded[0].routes[35]
      : chapter === 4
        ? still.active
        : undefined;
  const intro = () => {
    if (busy) return;
    stop();
    setChapter(0);
    restart((g) => g + 1);
  };
  const enter = () => {
    setChapter(-1);
    freeze(false);
    setReset((v) => v + 1);
  };
  const filmedCity = useMemo(() => city(42), []);
  return (
    <main className={stage ? "story" : "workspace"}>
      <CityView
        city={stage ? filmedCity : c}
        frame={stage ? still : frame}
        chapter={chapter}
        lens={stage ? storyLens : lens}
        split={stage ? 3 : split}
        selected={stage ? 35 : selected}
        region={!stage && region}
        route={
          stage
            ? storyRoute
            : response.event &&
                ["Outage", "ACK timeout", "Shared loss"].includes(
                  response.event.kind,
                )
              ? (response.event.path ?? frames[index - 1]?.routes[selected])
              : path
        }
        second={
          stage ? (chapter === 3 ? recorded[0].backup[35] : undefined) : second
        }
        reset={reset}
        reduce={reduce}
        paused={stage && frozen}
        focus={stage ? undefined : focus}
        follow={stage ? undefined : follow}
        highlight={!stage && !!response.event}
        onPick={mapPick}
      />
      {stage && (
        <Story
          key={generation}
          chapter={chapter}
          setChapter={setChapter}
          reduce={reduce}
          exit={enter}
          paused={freeze}
        />
      )}
      <header>
        <button className="brand" onClick={intro} title="Open story">
          <Mark />
          HydraMesh
        </button>
        <span className="place">
          <MapPin size={15} />
          Basavanagudi, Bengaluru
        </span>
        <div className="spacer" />
        {stage ? (
          <button className="enter" onClick={enter}>
            {__SHARE__ ? "Explore replay" : "Enter control room"}{" "}
            <ArrowUpRight size={17} />
          </button>
        ) : (
          <span className="status">
            <i />
            {__SHARE__
              ? "Recorded run"
              : busy
                ? "Computing"
                : "Local simulation"}
          </span>
        )}
        <button
          title="Reduced motion"
          className={reduce ? "on" : ""}
          onClick={() => reduced(!reduce)}
        >
          <Scan size={18} />
        </button>
        {document.fullscreenEnabled && (
          <button
            title="Full screen"
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen()
            }
          >
            <Maximize2 size={17} />
          </button>
        )}
      </header>
      {!stage && (
        <>
          <nav>
            {panels.map((name, i) => {
              if (__SHARE__ && [1, 5].includes(i)) return null;
              const Icon = icons[i];
              return (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  className={panel === i && drawer ? "on" : ""}
                  onClick={() =>
                    panel === i && drawer ? show(false) : switchPanel(i)
                  }
                >
                  <Icon size={20} />
                  <span>{name}</span>
                </button>
              );
            })}
          </nav>
          <div className="mapTools">
            <button
              title="Reset camera"
              onClick={() => {
                setFocus(undefined);
                setFollow(undefined);
                setReset((v) => v + 1);
              }}
            >
              <Compass size={19} />
            </button>
            {lensControls}
          </div>
          {!__SHARE__ && panel !== 6 && !region && (
            <MapActions
              tool={tool}
              busy={busy}
              canUndo={index > 0}
              undo={() => jump(index - 1)}
              choose={(t) => {
                choose(t);
                setError("");
                stop();
                if (t !== "Inspect" && innerWidth < 740) show(false);
              }}
            />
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
                {panel === 0 && (
                  <>
                    <div className="headline">
                      <span>
                        {strategyLabel(run.mode)} · Seed {seed}
                      </span>
                      <h3>
                        {frame.down.length
                          ? frame.down.length +
                            (frame.down.length === 1
                              ? " node offline"
                              : " nodes offline")
                          : "Network online"}
                      </h3>
                    </div>
                    {alarm && (
                      <button className="report" onClick={() => switchPanel(4)}>
                        {alarm.type}{" "}
                        {alarm.location !== null
                          ? "· " + nameOf(alarm.location)
                          : ""}{" "}
                        {seconds(alarm.delay)}
                        <ChevronRight size={16} />
                      </button>
                    )}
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
                          <dt>Model pressure</dt>
                          <dd>
                            {offline
                              ? "Offline"
                              : frame.pressure[selected].toFixed(3) + " bar"}
                          </dd>
                          <dt>Radio neighbours</dt>
                          <dd>
                            {
                              c.radio[selected].filter(
                                (i) => !frame.down.includes(i),
                              ).length
                            }
                          </dd>
                          <dt>Queued alerts</dt>
                          <dd>
                            {frame.buffer.filter((i) => i === selected).length}
                          </dd>
                        </>
                      )}
                    </dl>
                    <h4>Packet route</h4>
                    <p className="mono">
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
                    {!__SHARE__ && (
                      <button
                        className="primary"
                        onClick={() => switchPanel(1)}
                      >
                        Inject a failure <ArrowUpRight size={17} />
                      </button>
                    )}
                    <button className="row" onClick={() => switchPanel(4)}>
                      Inspect events <ChevronRight size={16} />
                    </button>
                    <button
                      className="row"
                      disabled={busy}
                      onClick={() => {
                        replay();
                        setPlaying(true);
                      }}
                    >
                      <Play size={15} />
                      Replay judge sequence
                    </button>
                  </>
                )}
                {panel === 1 && (
                  <fieldset disabled={busy}>
                    <p>
                      Pick a relay or drag a region. Changing a past frame
                      creates a new timeline from that point.
                    </p>
                    {selector}
                    <div className="grid">
                      <button
                        onClick={() =>
                          act(offline ? "restore" : "cut", [selected])
                        }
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
                    <p>
                      {c.pipes[selected]?.map(nameOf).join(", ") || "Gateway"}
                    </p>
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
                      Same seed, same events. Choose a strategy to see its route
                      on the city. Amber shows its pre-event spare.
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
                      Awareness is cumulative. Timing is for the selected
                      incident. Replay another strategy to see where the same
                      alert went.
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
                        <h3>
                          {alarm.type}
                          {alarm.location !== null
                            ? " · " + nameOf(alarm.location)
                            : ""}
                        </h3>
                        <p>
                          {alarm.delay !== null
                            ? seconds(alarm.delay) +
                              " · " +
                              (alarm.delay <= 5
                                ? "Within deadline"
                                : "Late arrival")
                            : "No confirmed delivery"}
                        </p>
                        <h4>Received evidence</h4>
                        {alarm.evidence.map((o) => (
                          <button
                            className="row"
                            key={o.id}
                            onClick={() => {
                              select(o.id);
                              setFocus(o.id);
                            }}
                          >
                            {nameOf(o.id)}
                            <span>{o.value.toFixed(3)} bar</span>
                            <span>{seconds(o.arrival)}</span>
                          </button>
                        ))}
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
                      Restore one device. Each candidate is evaluated against
                      the current topology using the same coverage rule.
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
          <footer>
            <div className="metrics">
              {[
                ["On time", pct(metrics.awareness)],
                ["Watched", pct(metrics.coverage)],
                ["Recovery", seconds(metrics.recovery)],
                ["Control", fmt(metrics.bytes / 1024, 1, " KiB")],
                ["Transmissions", metrics.tx],
                ["Missed", metrics.missed],
              ].map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <div className="timeline">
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
                onClick={() =>
                  setSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)
                }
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
          </footer>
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
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
