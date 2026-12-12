import { useEffect, useState } from "react";
import App from "./App";
import { ScenarioSwitch } from "./ScenarioSwitch";
import District from "./District";
export default function Shell() {
  const [scenario, setScenario] = useState(
    location.hash === "#street" ? "street" : "water",
  );
  useEffect(() => {
    const change = () =>
      setScenario(location.hash === "#street" ? "street" : "water");
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  if (scenario === "water") return <App />;
  return (
    <main className="workspace street-stub">
      <District />
      <header>
        <span className="brand">StreetMesh</span>
        <ScenarioSwitch />
      </header>
      <section className="scenario-pending">
        <h1>Parking · StreetMesh</h1>
        <p>StreetMesh scenario loading from the streetmesh branch</p>
        <p>
          Synthetic teaching model. Parking metrics will appear when the view
          module is connected.
        </p>
      </section>
      <section className="empty-metrics" aria-label="Parking metrics">
        No parking run loaded
      </section>
    </main>
  );
}
