export function ScenarioSwitch() {
  return (
    <div
      role="navigation"
      className="scenario-switch"
      aria-label="City scenario"
    >
      <a
        href="#water"
        aria-current={location.hash !== "#street" ? "page" : undefined}
      >
        Water · HydraMesh
      </a>
      <a
        href="#street"
        aria-current={location.hash === "#street" ? "page" : undefined}
      >
        Parking · StreetMesh
      </a>
    </div>
  );
}
