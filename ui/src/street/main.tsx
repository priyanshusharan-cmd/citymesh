// Standalone dev page for the parking scenario (the app itself mounts it from
// the shell at #street).
import { createRoot } from "react-dom/client";
import StreetScenario from "./mount";

createRoot(document.getElementById("root")!).render(<StreetScenario />);
