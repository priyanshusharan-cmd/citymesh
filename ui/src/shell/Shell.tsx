import { Suspense, lazy, useEffect, useState } from "react";
import App from "./App";

// The parking scenario loads on first visit, so the water scenario starts as fast as before.
const StreetScenario = lazy(() => import("../street/mount"));

const TITLES = {
  water: "HydraMesh — Basavanagudi, Bengaluru",
  street: "StreetMesh — Commercial Street, Bengaluru",
};

export default function Shell() {
  const [scenario, setScenario] = useState<"water" | "street">(
    location.hash === "#street" ? "street" : "water",
  );
  useEffect(() => {
    const change = () =>
      setScenario(location.hash === "#street" ? "street" : "water");
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.title = TITLES[scenario];
  }, [scenario]);
  if (scenario === "water") return <App />;
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          style={{ display: "grid", placeItems: "center", color: "#9fb4c4" }}
        >
          Loading the parking street
        </main>
      }
    >
      <StreetScenario />
    </Suspense>
  );
}
