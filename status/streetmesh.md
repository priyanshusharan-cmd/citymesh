# Status: branch `streetmesh`

Newest entry first. Format: see AGENTS.md section 5.

## 2026-12-13 11:30: Repair node gets an All button; asked HydraMesh for simpler controls
Done:        Chaos → Repair node row has an "All" button that repairs every broken sensor and pole and resets
             the district knockout slider (commit 6bc6e8e).
Requests to the other side: simplify the HydraMesh controls to match StreetMesh's single Controls panel and
             Chaos popover; full proposal in docs/HANDOFF.md (2026-12-13).
Contract:    no change

## 2026-12-13 04:00: city-wide self-healing mesh with a live resilience curve; simpler UI
Done:        backbone.ts is now a real graph: 527 bay sensors, pole units, 3 uplinks. Fewest-hop routes
             are recomputed when nodes fail (healing); re-routed links flash green, cut-off sensors go
             amber, failed nodes red. Side panel: "Knock out X% of the city mesh" slider plus a curve of
             sensors still heard vs nodes failed, healing vs fixed day-one routes (8 seeds, computed from
             the graph at load: 79% vs 50% heard at 20% failed). Break / Fix work on city nodes too.
             UI cut down: 4 tools, 3-step "How it heals", 3 metrics, one speed button.
             Roundabouts fixed (one car joins at a time; 0 overlaps in 10 min headless).
Next:        plug into the shell (contract 2.1); put the city curve into the Research Lab
Contract:    no change

## 2026-12-13 03:00: simpler UI, citywide network, boulevards, pets, driveways
Done:        UI in plain words: top bar is just Water / Parking and City / Network / Sign check; tools
             renamed (Look, Park a car, Break sensor, Dig road, Fix sensor) with a hint pill for the active
             tool; side panel opens with three "try this" buttons; event feed uses plain names; strategy is
             a "Network" dropdown; dock fits on one row (fixed the brand and dock overlaps).
             City: illustrative citywide radio backbone with uplink masts (Network view; labelled as not
             measured), inner ring roads are 4-lane boulevards with a planted median and double-armed
             lamps, bungalows with driveways and resident cars that pull in and back out, dogs on leads,
             street dogs and cats, textured trees, palms, bushes, flower beds, playgrounds, AC units,
             pilasters, solar panels and dishes on buildings, more car detail, cone-shaped headlight beams,
             moonlit night with stars, zoom to cursor from 5 m to the whole city. Sim and numbers unchanged.
             23 tests, lint, build, verify pass.
In progress: nothing
Next:        shared top bar and metric strip once contract 2.1 lands
Blockers:    contract 2.1
Requests to the other side: none new
Contract:    no change

## 2026-12-13 02:00: realistic windows, six car models, people on every pavement
Done:        Windows: recessed casements with frames, mullions, sills, reflective glass, curtains and blinds,
             bump and roughness maps. Cars: hatchback, sedan, SUV, taxi, van, auto-rickshaw (vans and autos in
             through traffic only), with bumpers, grille, plates, mirrors, pillars; daytime running lights,
             night headlights with a beam on the road, brake / tail / reverse / indicator lights. People:
             figures with swinging legs and arms, kurta and saree; strollers on every pavement besides the
             zebra crossers. 23 tests, lint, build, verify pass.
In progress: nothing
Next:        shared top bar and metric strip once contract 2.1 lands
Blockers:    contract 2.1
Requests to the other side: none new
Contract:    no change

## 2026-12-13 01:15: parking scenario mounted in the shell at #street
Done:        src/street/mount.tsx renders the street inside a shadow root, so the shell's element-level CSS
             (header, aside, button, p, dl) and the street's CSS can't affect each other. Shell.tsx (Abdul's
             file, separate commit for review) lazy-loads it at #street and sets the tab title; the water
             scenario loads exactly as before. Street top bar carries the same Water / Parking switch.
             Checked: open -> Water, switch to Parking, select a car, back to Water; 23 tests, lint, build,
             npm run verify (offline single file includes the street) pass.
In progress: nothing
Next:        one shared top bar and metric strip for both scenarios (needs contract 2.1 view API)
Blockers:    contract 2.1
Requests to the other side: (1) review the Shell.tsx commit in the PR; (2) last story chapter could end on
             a link to #street ("the same mesh, a different city service"); (3) contract 2.1 view API.
Contract:    no change

## 2026-12-13 00:30: traffic lights, pedestrians, roundabouts, day-night cycle, shared core
Done:        PR #6 merged and answered; street now imports sim/core (temporary copy deleted; recording
             byte-identical). sim/street/signals.ts: one 44 s signal plan, a pure function of time; simulated
             cars stop at red, treat amber as red when slow, never block a junction, and wait off screen
             ("queued") until their entry light is green. Headless check: 1 legal amber entry in 300 s.
             View: traffic lights showing the plan, pedestrians crossing on their walk phase (cars stop for
             them), roundabouts with give-way rules, hedged medians, stop lines, zebras, P / 30 / give-way
             signs, bus shelters, street lamps with night glow, balconies, signboards, roof gardens, glass
             towers, park benches; sun moves 06:00-19:00 with dawn and dusk, moonlit night; clock runs by default.
             Live check: 0 car-on-car overlaps in 300 samples. Sweep: StreetMesh 98% vs 76-84% at 0% loss,
             falseSafe 0 at every loss level. 23 tests, lint, build pass.
In progress: nothing
Next:        plug StreetView into the shell once contract 2.1 lands; Research Lab rows from street.sweep()
Blockers:    contract 2.1 PR from hydramesh
Requests to the other side: open the contract-only 2.1 PR (view lifecycle in the PR #6 reply)
Contract:    no change

## 2026-12-12 23:00: bigger city, full road network, PR #6 reviewed
Done:        ui/src/street/roads.ts: one road layout (3 parking streets, cross roads at x ±54 and ±120,
             ring roads at z ±72 and ±118), every road runs into the fog. Simulated cars now turn in from
             the outer cross roads (traffic.ts EDGE 74 -> 120; recordings regenerated; sweep: StreetMesh 96%
             vs 76-82% at 0% loss, falseSafe 0 at every loss level). city.ts: 8 building rows, back-to-back
             buildings, tile roofs, cornices, park squares with fountains, taller skyline at the back.
             ambient.ts: through traffic on all cross and ring roads, left-hand lanes, gives way at junctions.
             PR #6 (hydramesh core + shell) reviewed: 23 tests, lint, builds pass; core matches street's copy.
In progress: merging PR #6 and replying there with the view lifecycle needs the street has
Next:        replace sim/street/core.ts with sim/core imports; plug StreetView into the shell after 2.1
Blockers:    none
Requests to the other side: contract 2.1 with the view lifecycle (create, frame, setInsets, setLens, pick,
             project, dispose, inspector, chapters, metric strip) and both clarifications (scene colours, falseSafe).
Contract:    no change

## 2026-12-12 22:00: street view becomes a daylight city
Done:        ui/src/street/city.ts: building blocks with window facades (lit at night), shop fronts and
             awnings, rooftop water tanks, street trees, lamps, parks. ui/src/street/ambient.ts: through
             traffic on the cross roads that keeps its distance and yields to simulated cars at junctions
             (scenery only, never counted). Radio and signs lenses dim the city so the data stands out.
             Parking signs stay inside the open stage. Sim and numbers unchanged; 21 tests pass.
In progress: nothing
Next:        plug StreetView into the shell once the view API exists; Research Lab rows from street.sweep()
Blockers:    none
Requests to the other side: contract 2.1 wording for section 7: "data marks and panels use the six colours;
             scene materials (ground, buildings, trees, vehicles) may use natural colours". The street now
             relies on this. Same three requests as the entry below still open.
Contract:    no change (2.1 clarification requested)

## 2026-12-12 20:30: street sim, live 3D street with parking cars, contract v2 merged
Done:        PRs #1 and #2 (contract v2, rules) merged to main after Abdul's approval; main merged into streetmesh.
             ui/sim/street: 96 bay sensors, two lamp-post gateways, cars that drive, indicate and parallel-park,
             parked cars shadow their own sensor's radio, four strategies, honest signs (free expires after 30 s),
             signature incident, sweep, recordings/street.json. 11 tests (tests/street.test.ts), all green.
             Sweep, 2 seeds, rush hour, 0% loss: on-time bay changes StreetMesh 93% vs 71-80% baselines;
             full bays shown free: StreetMesh 0 at every loss level, baselines 4-9.
             ui/src/street: live Three.js street. Run `cd ui && npm run dev`, open /src/street/index.html.
             Tools (inspect, send car, break, roadwork, repair), lenses (street, radio lifted above the
             street, signs vs street), live strategy switch, rival network run in parallel for the metric strip,
             event feed, clock over the demand curve, "Play incident" with captions. Checked at 1280x720 and 1920x1080.
In progress: the street page is standalone; it is not in the shell's scenario switch yet
Next:        swap sim/street/core.ts and types.ts for ui/sim/core once the refactor lands; plug StreetView into
             the shell (needs the view API); Research Lab rows from street.sweep()
Blockers:    none
Requests to the other side: (1) core API exactly as contract section 3, so street drops its temporary copy in
             sim/street/core.ts; (2) a scenario plug-in point in the shell (contract 2.1: layer, lenses, inspector,
             chapters); (3) contract 2.1 wording for falseSafe in the street: "a bay taken for over 30 s that the sign
             shows free" (falseAlarms is always 0 for parking)
Contract:    no change (2.1 clarification requested above)

## 2026-12-12: contract v2, branch plan written
Done:        contract v2 (one app, two scenarios) and rules PRs opened; plans/streetmesh.md written
In progress: nothing on code yet
Next:        wait for the core refactor (Mesh-based routing) from hydramesh, then build ui/sim/street (plans/streetmesh.md block A)
Blockers:    contract v2 PR needs Abdul's approval; core refactor needed before street sim can call routing
Requests to the other side: core API exactly as contract v2 section 3 (gateways from the mesh, send() takes a loss function,
             coverage()/recommend() take a near function); a scenario switch with a street stub
Contract:    v2.0 PR opened (contract-v2 branch)
