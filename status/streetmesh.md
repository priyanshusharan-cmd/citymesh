# Status: branch `streetmesh`

Newest entry first. Format: see AGENTS.md section 5.

## 2026-12-12: contract v2, branch plan written
Done:        contract v2 (one app, two scenarios) and rules PRs opened; plans/streetmesh.md written
In progress: nothing on code yet
Next:        wait for the core refactor (Mesh-based routing) from hydramesh, then build ui/sim/street (plans/streetmesh.md block A)
Blockers:    contract v2 PR needs Abdul's approval; core refactor needed before street sim can call routing
Requests to the other side: core API exactly as contract v2 section 3 (gateways from the mesh, send() takes a loss function,
             coverage()/recommend() take a near function); a scenario switch with a street stub
Contract:    v2.0 PR opened (contract-v2 branch)
