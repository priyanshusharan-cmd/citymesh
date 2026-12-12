# HydraMesh · agent handoff

Track 1 PS3. A simulated trench damages water pipes and radio relays together. Measure **all** leaks correctly located within 5 s, including silent sources. Seed 42 shows S036 losing two same-street routes, switching corridors, then being inferred during isolation.

- One TypeScript engine in `sim/` feeds Node experiments and a browser worker. Keep truth out of inference. Label assumptions and preserve misses.
- All modes use `src/City.tsx`. The story and charts use `recordings/judge.json`. Keep the offline simulator in `dist/` and worker-free replay in `share/`.
- Run `npm ci`, `npm run dev`. After engine changes run `npm run record`. Validate with `npm test`, `npm run build`, `npm run verify` (Chrome).
- Read the latest `progress.md` entry before edits. See `user.md` for the file map and demo. Reconcile onsite rules before competition use.
- Commit only as Arsh1255 with the repository-local identity. No co-author trailers.
Read ../AGENTS.md and ../status/ui.md first. Run these commands from ui/. The standalone model predates the shared v1.0 contract.
