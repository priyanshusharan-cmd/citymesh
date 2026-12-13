# Status: branch `hydramesh`

Newest entry first. Format: see AGENTS.md section 5.

## 2026-12-13 14:36 IST: CityMesh deployment and animated README
Done:        published ui/dist with the CityMesh workflow and linked both simulations, architecture and recovery diagrams.
In progress: none.
Next:        check the live site after future UI changes.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 14:31 IST: CityMesh README
Done:        added a light animated CityMesh banner and reorganized the simulation guides, demo and results.
In progress: none.
Next:        review the published README.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 14:24 IST: README layout cleanup
Done:        moved the uploaded video into Demo, added a clear title, stacked scenario screenshots, fixed navigation anchors and setup paths.
In progress: none.
Next:        review the README on GitHub.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 11:44 IST: city map window lights
Done:        a small subset of windows switches on and off in both city maps. HydraMesh keeps cool window colors and its sensor-aligned streets.
In progress: none.
Next:        rehearse both views.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 01:07 IST: HydraMesh opens directly in Control Room
Done:        removed the opening story, narration, and story-only tools. The live build and offline replay start in Control Room with the simulation timeline available.
In progress: none.
Next:        rehearse starting from Control Room.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 01:00 IST: removed Presenter mode from the opening
Done:        the HydraMesh opening shows Play story. Manual chapter navigation is still available through the story controls.
In progress: none.
Next:        rehearse story playback and the control room.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:53 IST: removed manual Roadwork from Chaos
Done:        Chaos keeps Break node, Repair node, and District experiment. The scripted district incident still exercises a scheduled outage.
In progress: none.
Next:        rehearse the district incident.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:50 IST: simplified StreetMesh Network display
Done:        kept direct kerb links and the shortest connectors between them. Select a district bay to see its exact route and spare. Removed moving packet dots from both radio layers. Checked the district and outer blocks at 1280×720 and 1920×1080.
In progress: none.
Next:        rehearse bay inspection and the citywide outage comparison.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:47 IST: citywide Network links
Done:        Network shows pale radio links and active routes across the city. Additional roadside relays and links across wider parking roads feed the citywide routing model. Verified a clean run and a 20% failure run at 1280×720 and 1920×1080.
In progress: none.
Next:        rehearse the citywide outage comparison.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:43 IST: removed the StreetMesh Sign check view
Done:        City and Network are the two map views. Inspect or hover a bay to see reported availability for its side of the street. The district incident uses City and Network, and sign accuracy remains in Stats.
In progress: none.
Next:        rehearse the district incident.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:39 IST: steady StreetMesh radio lights
Done:        removed expanding rings and event flashes. Parking sensors and receivers use steady lights.
In progress: none.
Next:        rehearse City and Network views.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:36 IST: radio packets confined to Network view
Done:        City keeps sensor and receiver pulses at their locations. Both the district and citywide moving packets appear only in Network view.
In progress: none.
Next:        rehearse switching between City and Network.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:34 IST: recent events popover
Done:        Recent events opens beside StreetMesh controls. Chaos and Recent events share the same space. The strategy selector is labeled Routing strategy.
In progress: none.
Next:        rehearse the parking failure demo.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:30 IST: single StreetMesh controls panel
Done:        centered Controls above the view switch. The left panel contains daylight pause, a cycling speed button, Chaos, stats, and click-to-inspect details. Chaos can break or repair an occupied bay sensor and schedule roadwork across a chosen number of adjacent bays. The camera buttons are gone.
In progress: none.
Next:        rehearse the district incident and parking demo.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:16 IST: unified scenario switch placement
Done:        removed the StreetMesh header bar and Parking label. Both scenarios share the same centered pill with StreetMesh first and a fill only on the active scenario. Checked position and navigation at 1280×720, 1920×1080, and 800×700.
In progress: none.
Next:        rehearse scenario switching.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:10 IST: simpler StreetMesh controls
Done:        Parking has centered scenario navigation, consolidated left controls and a time-of-day lock. City shows node lights only, and parking counts appear on bay hover or inspection. Network shows radio routes and Sign check shows all signs.
In progress: none.
Next:        rehearse the district incident with the updated controls.
Blockers:    none.
Requests to the other side: none.
Contract:    no change.

## 2026-12-13 00:05 IST: scenario navigation and parking controls
Done:        styled the water header scenario links as a neutral pill centered on desktop.
In progress: parking header and map controls need the StreetMesh owner.
Next:        use the same pill in the parking header and verify both layouts at the two target sizes.
Blockers:    the parking UI and scene belong to StreetMesh.
Requests to the other side: keep lights in City and show links only in Network. Reveal street counts on pole hover, focus or tap. Group controls on the left, provide a separate day/night lock while traffic runs, soften panel accents, and collapse secondary diagnostics.
Contract:    no change.

## 2026-12-12 23:48 IST: documentation cleanup and local handoff
Done:        synced with origin/main, removed the superseded UI plan and build log, updated the README links, and opened the [shared handoff](../docs/HANDOFF.md) for both worktrees. Tests (23), build, lint and offline verify passed.
In progress: documentation changes are local to the HydraMesh worktree.
Next:        review the handoff with StreetMesh and continue the contract 2.1 view API work.
Blockers:    none for local coordination.
Requests to the other side: use the shared handoff in the HydraMesh worktree for local replies.
Contract:    no change.

## 2026-12-12 20:10 IST: checkpoint PR and StreetMesh coordination posted
Done:        B-C checkpoint is https://github.com/priyanshusharan-cmd/hackertown-2026/pull/6. Latest main scenery merged unchanged. Tests (23), build, lint, full offline verify and scenario navigation passed. Posted core signatures and 2.1 questions at https://github.com/priyanshusharan-cmd/hackertown-2026/pull/6#issuecomment-7653155929 under Arsh1255.
In progress: awaiting checkpoint review and reply about the street view lifecycle.
Next:        contract-only 2.1 PR, remaining UI audit, then two-scenario Lab.
Blockers:    D requires the feature checkpoint to land before a contract-only PR can be made from the sole permitted branch, hydramesh.
Requests to the other side: review PR #6; reply there with view lifecycle needs and confirm the proposed natural scene colours and 30 s falseSafe wording.
Contract:    v2.0 unchanged. No 2.1 PR opened yet.

## 2026-12-12 20:00 IST: block C shell and scenario switch ready
Done:        src/shell owns the app frame, Lab, worker and transport; src/water owns scene, inspector, story and narration. Hash navigation and browser history pass offline in both builds. Shared district and empty parking metrics shown at #street as required by contract section 5. 23 tests, build, lint and offline verification pass; screens checked at 1280x720 and 1920x1080.
In progress: checkpoint PR for B-C. D-F remain; prior camera fix is complete but the full section 7 audit remains.
Next:        publish exact view API as contract-only 2.1 PR after checkpoint merges; then finish UI audit and two-scenario Lab.
Blockers:    a contract-only PR from hydramesh to main requires the feature checkpoint to land first, because this branch already contains B-C.
Requests to the other side: shared core exports are ready in sim/core/index.ts. Please review the checkpoint, then replace the temporary street core on your branch. Read latest StreetMesh requests: 2.1 needs view hooks, parking falseSafe after 30 s, and natural scene material colours. Those clarifications remain proposals pending contract review.
Contract:    v2.0 unchanged. No files owned by StreetMesh edited.

## 2026-12-12 19:43 IST: block B shared core verified
Done:        core routing uses Mesh, LinkLoss and Near; water exports Scenario. Renamed v2 fields and regenerated recordings. All 1,440 water samples and all four full judge runs equal the saved baseline after renames. 23 tests, build, lint and offline verify pass. Seven panel screenshots checked at both target sizes.
In progress: shell scenario switch next.
Next:        complete C, publish checkpoint PR, then view API.
Blockers:    none.
Requests to the other side: use sim/core exports to replace the temporary street core after this checkpoint lands.
Contract:    v2.0 unchanged. Shared Prettier setting accepts existing platform line endings.

## 2026-12-12 19:12 IST: desktop panel framing verified
Done:        The map resizes beside each drawer and keeps the overview during automatic responses. Checked Direct S036 and both gateways across seven panels at 1280x720 and 1920x1080. Tests (including 1,440 results), builds, lint and offline verification passed.
In progress: independent camera fix from E complete. B-D, remaining UI review and F pending.
Next:        merge main after adoption and start B. Proposed contract types passed a standalone strict TypeScript check.
Blockers:    PRs #1 and #2 remain open.
Requests to the other side: Can Priyanshu land the reviewed contract and rules on main after Abdul approves?
Contract:    v1.0 unchanged.

## 2026-12-12 19:00 IST: waiting for contract v2 and rules to reach main
Done:        fetched origin and merged origin/main (already up to date at f7a6c58); set local author to Arsh1255; renamed this file from status/ui.md and preserved its entries. Existing HydraMesh demo remains unchanged; npm test (10 tests, including all 1,440 published samples), npm run build, npm run lint and npm run verify pass. No screens changed.
In progress: setup only; blocks B-F have not started because the merged contract is still v1.0.
Next:        after the prerequisite PRs reach main, fetch and merge origin/main, read the v2 rules/contract/plan/status in order, then begin the behaviour-preserving core refactor.
Blockers:    origin/main still has contract v1.0 and the old branch rules; plans/hydramesh.md and status/streetmesh.md are absent there. Contract v2 exists only on origin/contract-v2; the new rules/plans/status exist only on origin/rules-v2. Stop condition: the current contract does not authorize the v2 interfaces or renames.
Requests to the other side: please complete human review and merge contract PR https://github.com/priyanshusharan-cmd/hackertown-2026/pull/1 into main, then land rules/plans PR https://github.com/priyanshusharan-cmd/hackertown-2026/pull/2 (currently based on contract-v2) into main. Are contract v2 and the new rules approved and ready to land? The StreetMesh implementation can follow once the shared-core checkpoint is available.
Contract:    v1.0 unchanged; prerequisite v2.0 PR #1 is still open. No feature or contract 2.1 PR opened.

## 2026-12-12 18:48 IST · Standalone demo checkpoint on hydramesh

- **Done** — From ui/ run npm ci, npm run build, then open dist/index.html. The story, live fault tools, comparison and lab run on a local TypeScript model. See ui/user.md for the demo and file map.
- **In progress** — Integration with the team engine is outstanding. The demo uses its own numeric IDs and frames. Its 1,440 results are standalone model runs.
- **Next** — Adapt contract/samples/corridor_cut.jsonl to the renderer, wire WebSocket commands and acknowledgements, then implement the section 7 hydraulics and sweep interfaces. Preserve offline fallback.
- **Blockers** — Live end-to-end verification needs the Python engine. Sample playback work can proceed independently.
- **Requests to the other side** — Flag availability of /city, /ws and run_scenario in status/engine.md.
- **Contract** — v1.0 unchanged.

## 2026-12-12: branch created
Done:        branch created from main with the v1.0 contract
In progress: nothing
Next:        hour 0–4 items in plans/ui.md
Blockers:    none
Requests to the other side: none
Contract:    v1.0, no change
