# HydraMesh

An interactive simulation of a water network in Basavanagudi, Bengaluru, with 120 sensor sites, two radio gateways and a shared view of radio routes and pipe connections. A trench can damage both systems. The experiment asks whether a control room can still locate a leak within five seconds.

**Open the prepared build** by double-clicking `Start HydraMesh.cmd` on Windows or opening `dist/index.html` in Chrome. The standalone `share/index.html` is the replay edition. Both files work without internet once built.

## Build from a clone

Use Node.js 24 and npm. Run these commands from `ui/`.

```sh
npm ci
npm run dev
```

Run the following separately for release checks. The last command expects an installed Chrome browser.

```sh
npm test
npm run build
npm run verify
```

- `npm run sim -- 42` prints the judge scenario using all four strategies.
- `npm run record` regenerates the four traces and 1,440 experiment rows. Review the change and rebuild both editions after engine edits.
- `npm run film` records the built story using Chrome and FFmpeg. The optional MP4, HTML builds, test captures and dependencies stay local.
- Serve the contents of `share/` at the root of a static host for the public companion. The live simulator worker is excluded.

[HydraMesh presenter guide](user.md) · [HydraMesh status](../status/hydramesh.md) · [Shared handoff](../docs/HANDOFF.md)

This is a synthetic teaching model. It has no physical devices, municipal data access or control authority.
