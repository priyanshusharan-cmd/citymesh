export function ScenarioSwitch({
  active = "water",
}: {
  active?: "water" | "street";
}) {
  return (
    <div
      role="navigation"
      className="scenario-switch"
      aria-label="City scenario"
    >
      <a href="#street" aria-current={active === "street" ? "page" : undefined}>
        StreetMesh
      </a>
      <a href="#water" aria-current={active === "water" ? "page" : undefined}>
        HydraMesh
      </a>
    </div>
  );
}
