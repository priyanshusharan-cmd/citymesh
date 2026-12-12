# Build log

- Verified main and origin, preserved the initial commit and configured Arsh1255 locally.
- Chose one typed event engine for browser workers and headless experiments. Static packaging eliminates a runtime service dependency.
- Paused at user request. See the final handoff below.

## 01 · Engine verified · 13d6792

- Added seeded 120-node radio and pipe graphs, two gateways, route advertisements, failover, pressure inference, buffering and reproducible experiments.
- Early inference incorrectly localized a test leak. Added a 1.8 s evidence collection window and used the nominal pressure reference. The fixed scene now identifies S036 correctly from surviving readings.
- npm test passed 7 of 7. npm run record generated 1,440 matched samples. At 50% loss the replay averages 38.33% on-time detection for HydraMesh versus 25% for reactive routing. Corridor diversity alone does not consistently win.
- Scope of evidence is a simplified simulation. The timers and communication costs are model assumptions, not field measurements.

## 02 · Shared rendering environment

- Created an instanced Three.js district, perspective camera, separate radio and water overlays, depth control, picking, orbit, zoom and a 2D fallback.
- TypeScript check passed. Browser composition and interaction testing still to come.
- Next up is local worker integration, timeline controls and recording playback.

## 03 · Live controls and investigation

- Wired the worker to run identical commands through all four routing strategies. Added event scrubbing, arbitrary outage selection, gateway faults, permits, fading links, pressure dips and ten-minute queue expiry.
- Added shared graph controls, fault studio, evidence inspection, counterfactual comparison and single-device repair ranking. TypeScript passed after integration.
- Created an offline browser test for both standalone editions. First packaged test is in progress.

## 04 · Offline packaging verified

- Chrome opened the file directly in offline mode. Its first attempt to start a module worker failed. Switched the bundled worker to a classic IIFE and reran the same test successfully.
- Browser smoke covered live isolation, evidence, repair ranking, comparative playback and opening the static edition at phone size. Checked rendered captures for the control room and arena.
- Added the Research Lab chart, metric filters, per-seed inspection, statistics and exports. Wiring it to the city and recording the cinematic timeline next.

## 05 · Cinematic integration

- Commit 7a1ee64 preserves the runnable worker, city, comparison tools and experiment bench.
- Choreographed nine chapters over the recorded scenario with camera targets, risk overlays, observed pressure readings and measured deadline bars. Added manual and automatic transport, transcript, caption controls and scroll navigation.
- Generated nine English MP3 clips locally with the installed Windows voice. Measured all nine with ffprobe. Longest clip is 10.91 s, within its 14 s chapter. No remote voice service is needed.
- Verifying story layout and offline build separation next.

## 06 · Browser validation

- Both single-file builds compiled. Checked the opening, trench, alternate route, isolation, pressure readings and research chart in Chrome with network disabled.
- scripts/verify.mjs passed a 144-trial UI sweep, replaying a selected seed, dual-gateway failure and repair, switch to the twin view, and phone-size replay restrictions.
- Review found two refinements. The trench should be easier to see behind large type. The share build should omit even the unused worker blob that Vite retained after removing the worker constructor.

## 07 · Visual polish and build separation

- Added world-space work-zone hatching and an inference wave using custom shaders. Revised trench and detour cameras to keep the damaged area legible next to the text.
- Added a build-time alias so the static edition excludes the simulator worker. scripts/bundle-check.mjs confirms independent files, nine embedded audio clips and a worker only in dist.
- Added the optional Chrome + FFmpeg recorder and started capturing the player for the judging backup. Working through final source cleanup and reproducibility checks.

## 08 · Backup, integrity and direct manipulation

- Captured the actual player in Chrome. The narrated H.264/AAC backup is 112.12 seconds at 1280×720. Checked the work-zone frame and both streams.
- Tightened route repair to consume the exact spare stored in the previous frame. A new regression test caught absent versus undefined event paths on JSON reload. Optional paths are now omitted consistently. All 10 tests including a full regeneration of 1,440 samples passed.
- Added direct Inspect, Break, Leak and Repair tools, camera response, node hover, expanding markers, a timestamped response strip and undo. An upstream sensor using the cut relay is followed where possible. Verification in progress.
- Shortened PLAN.md to an agent handoff. Detailed explanations belong in user.md.

## 09 · Standalone demo checkpoint on hydramesh

The team added branch ownership and contract v1.0 after the demo was built. The standalone project is now under ui/. Earlier commit IDs refer to the original local prototype. See ../status/ui.md for the current handoff. Source and narration are included. Regenerate HTML locally. ZIP, public deployment and integration with the Python engine are pending.
