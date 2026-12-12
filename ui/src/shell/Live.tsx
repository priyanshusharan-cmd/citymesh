import { useEffect, useMemo, useState } from "react";
import { MousePointer2, Unplug, Droplet, Wrench, Undo2 } from "lucide-react";
import { type Frame, type EventRow, nameOf } from "../../sim/model";
const brushes = ["Inspect", "Break", "Leak", "Repair"] as const;
export type Brush = (typeof brushes)[number];
export function MapActions({
  tool,
  choose,
  undo,
  canUndo,
  busy,
}: {
  tool: Brush;
  choose: (t: Brush) => void;
  undo: () => void;
  canUndo: boolean;
  busy: boolean;
}) {
  return (
    <div className="mapActions choices" aria-label="Direct map tools">
      {brushes.map((b, i) => {
        const Icon = [MousePointer2, Unplug, Droplet, Wrench][i];
        return (
          <button
            key={b}
            title={b + " on map"}
            aria-pressed={b === tool}
            className={b === tool ? "on" : ""}
            onClick={() => choose(b)}
          >
            <Icon size={15} />
            {b}
          </button>
        );
      })}
      <button
        aria-label="Undo last event"
        title="Undo last event"
        disabled={!canUndo || busy}
        onClick={undo}
      >
        <Undo2 size={15} />
      </button>
    </div>
  );
}
// A visual retelling of a completed action. Preserve the logged timestamps
// while giving simultaneous messages a minimum readable time on screen.
export function useResponse(
  f: Frame,
  enabled: boolean,
  reduce: boolean,
  rate: number,
) {
  const beats = useMemo(() => {
    if (!enabled || !f.t) return [];
    const rows = f.events.filter(
      (e) => !["Heartbeat", "Telemetry"].includes(e.kind),
    );
    const end = rows.at(-1);
    return rows.length > 4
      ? [rows[0], rows[1], rows[rows.length - 2], end!]
      : rows;
  }, [f, enabled]);
  const [cursor, update] = useState<{ frame: Frame; i: number } | null>(null);
  useEffect(() => {
    if (!beats.length) {
      update(null);
      return;
    }
    const last = beats.length - 1;
    update({ frame: f, i: reduce ? last : 0 });
    const timers = beats.map((_, i) =>
      window.setTimeout(() => update({ frame: f, i }), (i * 830) / rate),
    );
    if (reduce) timers.forEach((t) => clearTimeout(t));
    timers.push(
      window.setTimeout(
        () => update(null),
        (reduce ? 0 : (last * 830) / rate) + 3100,
      ),
    );
    return () => timers.forEach((t) => clearTimeout(t));
  }, [beats, reduce, rate, f]);
  const i = cursor?.frame === f ? cursor.i : -1;
  return { event: beats[i], count: beats.length, i };
}
export function Response({
  event: e,
  count,
  i,
  inspect,
}: {
  event: EventRow;
  count: number;
  i: number;
  inspect: () => void;
}) {
  return (
    <button className="response" aria-live="polite" onClick={inspect}>
      <span className="tick">{e.t.toFixed(3)} s</span>
      <span key={i} className="responseCopy">
        <b>{e.kind}</b>
        <span>
          {e.text.length > 78
            ? "Affected devices · " + e.text.split(",").length
            : e.text}
        </span>
      </span>
      <span className="dots">
        {Array.from({ length: count }, (_, n) => (
          <i className={n <= i ? "lit" : ""} key={n} />
        ))}
      </span>
    </button>
  );
}
export function brushAction(tool: Brush, id: number, frame: Frame) {
  if (tool === "Inspect") return null;
  if (tool === "Leak" && id >= 120)
    return "Select a pressure sensor to inject a leak.";
  if (
    tool === "Repair" &&
    ![...frame.down, ...frame.fading, ...frame.permits].includes(id)
  )
    return nameOf(id) + " is already online.";
  if (tool === "Break" && frame.down.includes(id))
    return nameOf(id) + " is already offline.";
  return {
    kind:
      tool === "Repair"
        ? ("restore" as const)
        : tool === "Break"
          ? ("cut" as const)
          : ("leak" as const),
    ids: tool === "Leak" ? [] : [id],
  };
}
