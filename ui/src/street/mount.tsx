// The parking scenario as one component the shell can mount.
//
// It renders inside a shadow root, so the shell's stylesheet (which styles bare
// header, aside, button, p and dl elements for the water scenario) cannot reach
// the street, and the street's stylesheet cannot reach the water scenario.
// Fonts are the exception: @font-face only works at document level, so those
// rules are added to the document once.
import { useEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import css from "./street.css?inline";
import { App } from "./App";

function addFonts() {
  if (document.getElementById("street-fonts")) return;
  const style = document.createElement("style");
  style.id = "street-fonts";
  style.textContent = (css.match(/@font-face\s*{[^}]*}/g) ?? []).join("\n");
  document.head.appendChild(style);
}

export default function StreetScenario() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    addFonts();
    const el = host.current!;
    const shadow = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    shadow.replaceChildren();
    const style = document.createElement("style");
    style.textContent = css;
    const mount = document.createElement("div");
    shadow.append(style, mount);
    const root: Root = createRoot(mount);
    root.render(<App />);
    // Unmount after React finishes the current commit.
    return () => queueMicrotask(() => root.unmount());
  }, []);
  return <div ref={host} className="street-host" />;
}
