# Branch `streetmesh`: Priyanshu + Claude Code

**Goal:** add the parking scenario, StreetMesh, to the shared app. It uses the same healing core, strategies, metrics and
screens as HydraMesh, so the judges see one method that works in two city services.

Read first: `AGENTS.md` → `contract/CONTRACT.md` → this file → `status/hydramesh.md`.

## The scenario in one paragraph

Commercial Street area, Bengaluru (stylised). There are 96 in-ground bay sensors on 3 streets (32 each) and 2 gateways on lamp posts.
A parked car sits right on top of the sensor and shadows its radio, so links fade exactly when the street is full. Rush hour is when
drivers need the data most and when the mesh is weakest. Resurfacing a street takes out a whole row of sensors at once.
The street sign must never send a driver to a bay that is taken: **unknown is never shown as free.**

## Model (all seeded through core `noise`)

| Part | Rule |
|---|---|
| Mesh | Bays every 2 scene units along each street; radio links to ±1 and ±2 bays on the same street, plus cross-street links at corners; 2 gateways. `zone` = street. |
| Occupancy truth | Hourly occupancy curve: about 0.35 at 03:00 and about 0.92 at 19:30. Cars `arrive`/`leave` as events. Truth is kept only in the engine's scoring state. |
| Link loss | `loss(u,v) = base(u,v) + 0.6 × car over u or v`, capped at 0.9. This goes into core `send()`. This is the scenario's main idea. |
| Report | A bay sends its state on change, plus a 60 s heartbeat. Reports queue in the bay until a route exists (rung 2–3), and a queued report goes out when the car leaves. |
| Street summary | Each street's head node sends one summary ("Street 2: 3 free, 2 unknown") instead of 32 reports at rush hour. |
| Sign | Built only from delivered reports. A report older than 120 s, or never received, makes the bay `unknown`. |

## Healing ladder (contract rungs)
`0` normal · `1` pre-heal from the resurfacing permit · `2` stored spare route off the shadowed street · `3` rediscovery flood ·
`4` **street range**: the sign shows "≥ 3 free · 2 unknown" from delivered reports only · `5` bays declared blind.

## Metrics (contract Stats, deadline 30 s)
- `awareness`: % of real bay changes the sign shows correctly within 30 s (bays under dead sensors still count).
- `falseSafe`: taken bays shown as free. This must be 0 for `Full`, and a test asserts it.
- `coverage`, `recovery`, `bytes`, `tx`, `missed`: same meaning as water.

## Signature incident (judge run, `recordings/street.json`)
t=0 is 19:00 and the street is filling → t=40 a resurfacing permit on Street 2 (Full pre-heals) → t=60 Street 2 bays 9–14 are cut → cars arrive and leave
during the cut → t=120 a second cut isolates the far end of Street 2 → rung 4 range on the sign → t=180 restore, queued reports replay.

## Blocks, in order

### A. Street sim (hour 0–4, needs core refactor block B on `hydramesh`)
- `ui/sim/street/mesh.ts`, `occupancy.ts`, `engine.ts`, `index.ts` exporting `street: Scenario<StreetFrame>`.
- Tests in `ui/tests/street.test.ts`: determinism per seed; `falseSafe === 0` for Full at every loss level; estimator imports no truth;
  rush hour is worse than 03:00 for Reactive; the recording matches the engine.

### B. Street scene (hour 4–9, needs contract 2.1 view API)
- `ui/src/street/`: bays as kerb slots, cars as simple boxes that sit on the sensor, a shadow ring on shadowed links, and street signs with the
  shown count. Lenses: `Radio, Bays, Twin, Risk, Blind`. The inspector shows bay state, last report age, route and queue.
- The style is the shared system only (contract section 7). Nothing street-only in colour or type.

### C. Story and Lab (hour 9–17)
- Street chapters (5–6) in the same player and in the same voice as water. Add street rows to the shared sweep.

## Cut list for this branch (in order)
1. Street story → keep only the Control Room scenario.
2. Street summaries → per-bay reports only.
3. The whole street scenario → HydraMesh ships alone. `main` must never depend on street code being finished.
