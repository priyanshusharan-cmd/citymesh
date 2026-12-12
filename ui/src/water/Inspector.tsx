import type { Verdict } from "../../sim/core/types";
import { nameOf } from "../../sim/water/model";
import { seconds } from "../shell/data";
export default function Inspector({
  alarm,
  pick,
}: {
  alarm: Verdict;
  pick: (id: number) => void;
}) {
  return (
    <>
      {" "}
      <h3>
        {alarm.type}
        {alarm.location !== null ? " · " + nameOf(alarm.location) : ""}
      </h3>
      <p>
        {alarm.delay !== null
          ? seconds(alarm.delay) +
            " · " +
            (alarm.delay <= 5 ? "Within deadline" : "Late arrival")
          : "No confirmed delivery"}
      </p>
      <h4>Received evidence</h4>
      {alarm.evidence.map((o) => (
        <button
          className="row"
          key={o.id}
          onClick={() => {
            pick(o.id);
          }}
        >
          {nameOf(o.id)}
          <span>{o.value.toFixed(3)} bar</span>
          <span>{seconds(o.arrival)}</span>
        </button>
      ))}
    </>
  );
}
