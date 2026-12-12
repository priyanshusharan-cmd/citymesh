"""Generate contract-valid sample data: city.json and corridor_cut.jsonl.

Fake but consistent: routes, isolation and watch states are computed from the graph,
so the UI can be built before the engine exists. These are NOT experiment results.

Run:  python3 contract/samples/make_sample.py
"""
import json
import math
import random
from collections import deque
from pathlib import Path

V = "1.0"
SEED = 42
RANGE_M = 180
OUT = Path(__file__).parent
rng = random.Random(SEED)

# ---------- city ----------
CORRIDORS = [
    ("C1", "Bull Temple Road", "h", 400),
    ("C2", "Gandhi Bazaar Main Road", "h", 1000),
    ("C3", "DVG Road", "h", 1600),
    ("C4", "Krishna Rao Park Road", "v", 900),
    ("C5", "Netkallappa Circle Road", "v", 2100),
]
W, H = 3000, 2000
nodes, junctions, segments = [], [], []
by_corr = {}
n_id = 0
for ci, (cid, name, orient, at) in enumerate(CORRIDORS):
    ids = []
    for i in range(24):
        n_id += 1
        nid = f"N{n_id:03d}"
        if orient == "h":
            x, y = 62.5 + i * 125, at
        else:
            x, y = at, 41.7 + i * 83.3
        nodes.append({"id": nid, "kind": "sensor", "x": round(x, 1), "y": round(y, 1),
                      "corridor": cid, "segment": None})
        ids.append(nid)
    by_corr[cid] = ids
    # 6 pipe segments of 4 sensors, 7 junctions along the corridor
    jids = []
    for k in range(7):
        jid = f"J{len(junctions) + 1:02d}"
        jx, jy = (k * 500, at) if orient == "h" else (at, round(k * 333.3, 1))
        junctions.append({"id": jid, "x": jx, "y": jy})
        jids.append(jid)
    span = 500 if orient == "h" else 333.3
    for k in range(6):
        sid = f"P{len(segments) + 1:02d}"
        sens = ids[k * 4:(k + 1) * 4]
        for s in sens:
            next(n for n in nodes if n["id"] == s)["segment"] = sid
        segments.append({"id": sid, "from": jids[k], "to": jids[k + 1],
                         "length_m": span, "corridor": cid, "sensors": sens})

nodes.append({"id": "GW1", "kind": "gateway", "x": 20, "y": 1000, "corridor": None, "segment": None})
nodes.append({"id": "GW2", "kind": "gateway", "x": 2980, "y": 1600, "corridor": None, "segment": None})
pos = {n["id"]: (n["x"], n["y"]) for n in nodes}
links = []
ids_all = [n["id"] for n in nodes]
for i, a in enumerate(ids_all):
    for b in ids_all[i + 1:]:
        d = math.dist(pos[a], pos[b])
        if d <= RANGE_M:
            links.append({"a": a, "b": b, "quality": round(min(0.99, 0.97 - d / 900 + rng.uniform(-0.03, 0.03)), 2)})
adj = {n: set() for n in ids_all}
for l in links:
    adj[l["a"]].add(l["b"])
    adj[l["b"]].add(l["a"])

city = {"v": V, "seed": SEED, "name": "Basavanagudi (stylised)", "bounds": {"w": W, "h": H},
        "corridors": [{"id": c[0], "name": c[1]} for c in CORRIDORS],
        "nodes": nodes, "radio_links": links, "junctions": junctions, "segments": segments}

# ---------- helpers ----------
GWS = {"GW1", "GW2"}
SENSORS = [n["id"] for n in nodes if n["kind"] == "sensor"]
seg_of = {n["id"]: n["segment"] for n in nodes}


def paths(dead):
    """BFS from both gateways over live nodes: node -> path to a gateway (list), or None."""
    parent, q = {g: None for g in GWS}, deque(GWS)
    while q:
        u = q.popleft()
        for v in adj[u]:
            if v not in parent and v not in dead:
                parent[v] = u
                q.append(v)
    out = {}
    for s in SENSORS:
        if s in dead or s not in parent:
            out[s] = None
            continue
        p, u = [], s
        while u is not None:
            p.append(u)
            u = parent[u]
        out[s] = p
    return out


events, seq = [], 0


def emit(t, type_, **kw):
    global seq
    seq += 1
    events.append({"v": V, "seq": seq, "t": round(t, 2), "type": type_, **kw})


pk = 0


def packet(t, origin, path, kind="routine"):
    global pk
    pk += 1
    if path:
        emit(t, "packet", id=f"K{pk:06d}", kind=kind, origin=origin, path=path, sent_t=round(t, 2),
             outcome="delivered", latency_s=round(0.04 * len(path) + rng.uniform(0, 0.05), 3), dropped_at=None)
    else:
        emit(t, "packet", id=f"K{pk:06d}", kind=kind, origin=origin, path=[], sent_t=round(t, 2),
             outcome="buffered", latency_s=None, dropped_at=None)


# ---------- script ----------
dead, routes, seg_state = set(), {}, {}
leaks, alerts = [], 0


def reroute(t, reason, rung):
    global routes
    new = paths(dead)
    for s in SENSORS:
        if s in dead:
            continue
        if new[s] != routes.get(s):
            p = new[s] or []
            emit(t, "route_changed", node=s, next_hop=p[1] if len(p) > 1 else None, path=p,
                 rung=rung if p else 5, reason=reason)
    routes = new


def update_segments(t, suspected=()):
    watched = 0
    for sg in segments:
        sid = sg["id"]
        if sid in suspected:
            st = "suspected_leak"
        elif any(routes.get(s) for s in sg["sensors"]):
            st = "watched"
        else:
            st = "blind"
        if st in ("watched", "suspected_leak"):
            watched += 1
        if seg_state.get(sid) != st:
            emit(t, "segment_state", segment=sid, state=st)
            seg_state[sid] = st
    return watched / len(segments)


emit(0, "sim_started", seed=SEED, strategy="hydramesh", scenario="corridor_cut")
reroute(0, "startup", 0)
pipe_watched = update_segments(0)
known, total_leaks, recovery, ctrl = 0, 0, None, 1800
isolated_zones = {}

for step in range(0, 181):
    t = float(step)
    if step == 40:
        emit(t, "permit", corridor="C2", start_t=150, end_t=600)
    if step == 60:  # trench 1 on C3 cuts two relays and cracks P15
        for n in by_corr["C3"][9:11]:
            dead.add(n)
            emit(t, "node_failed", node=n, cause="trench")
        emit(t, "truth_leak", segment="P15", magnitude=0.45, start_t=t)
        total_leaks += 1
        reroute(t + 1.1, "ack_timeout", 2)
        recovery = 1.1
        ctrl = 4200
        src = by_corr["C3"][8]
        packet(t + 1.2, src, routes[src], kind="alert")
        alerts += 1
        emit(t + 1.6, "alert", id=f"A{alerts:04d}", segment="P15", state="direct",
             evidence={"sensors": [{"node": src, "drop_bar": -0.41}], "strength": "high"},
             latency_s=1.6, on_time=True)
        known += 1
        pipe_watched = update_segments(t + 1.6)
    if step == 110:  # trench 2 isolates the middle of C3
        for n in by_corr["C3"][16:18] + by_corr["C5"][18:21]:
            dead.add(n)
            emit(t, "node_failed", node=n, cause="trench")
        emit(t, "truth_leak", segment="P16", magnitude=0.5, start_t=t)
        total_leaks += 1
        reroute(t + 1.0, "rediscovery", 3)
        # connected groups of live nodes with no path become isolated zones
        lost = {s for s in SENSORS if s not in dead and not routes[s]}
        while lost:
            start = lost.pop()
            comp, q = {start}, deque([start])
            while q:
                u = q.popleft()
                for v in adj[u]:
                    if v in lost:
                        lost.discard(v)
                        comp.add(v)
                        q.append(v)
            zid = f"Z{len(isolated_zones) + 1}"
            isolated_zones[zid] = sorted(comp)
            emit(t + 1.2, "zone_isolated", zone_id=zid, nodes=sorted(comp))
        ev = [by_corr["C3"][8], by_corr["C3"][18], by_corr["C3"][19]]
        alerts += 1
        emit(t + 3.2, "alert", id=f"A{alerts:04d}", segment="P16", state="suspected",
             evidence={"sensors": [{"node": ev[0], "drop_bar": -0.22},
                                   {"node": ev[1], "drop_bar": -0.31},
                                   {"node": ev[2], "drop_bar": -0.18}], "strength": "high"},
             latency_s=3.2, on_time=True)
        known += 1
        pipe_watched = update_segments(t + 3.2, suspected={"P16"})
        for sg in segments:
            if seg_state[sg["id"]] == "blind":
                alerts += 1
                emit(t + 3.4, "alert", id=f"A{alerts:04d}", segment=sg["id"], state="insufficient",
                     evidence={"sensors": [], "strength": "low"}, latency_s=None, on_time=False)
        recovery = round((1.1 + 1.0) / 2, 2)
        ctrl = 5100
    if step == 150:
        reroute(t, "pre_heal", 1)  # permit window opens; no change in this sample but keeps the rung visible
    # routine traffic: about 2 packets per simulated second
    for _ in range(2):
        s = rng.choice(SENSORS)
        if s not in dead:
            packet(t + rng.random(), s, routes[s])
    alive = 1 - len(dead) / len(SENSORS)
    reach = sum(1 for s in SENSORS if routes.get(s)) / len(SENSORS)
    ctrl = max(1800, ctrl - 40)
    direct = 1 if total_leaks else 0
    emit(t, "metrics", awareness=round(known / total_leaks, 3) if total_leaks else 1.0,
         awareness_direct=round(min(known, 1) / total_leaks, 3) if total_leaks else 1.0,
         awareness_inferred=round(max(known - 1, 0) / total_leaks, 3) if total_leaks else 0.0,
         pipe_watched=round(pipe_watched, 3), alive=round(alive, 3), reachable=round(reach, 3),
         control_bytes_per_min=ctrl, false_alarms=0, recovery_s=recovery)

events.sort(key=lambda e: (e["t"], e["seq"]))
for i, e in enumerate(events, 1):  # seq follows file order
    e["seq"] = i
summary = {"strategy": "hydramesh", "failure_mode": "corridor", "failure_pct": round(len(dead) / len(SENSORS), 3),
           "seed": SEED, "awareness": 1.0, "awareness_direct": 0.5, "awareness_inferred": 0.5, "false_alarms": 0,
           "pipe_watched": round(pipe_watched, 3), "recovery_s": recovery, "control_bytes_per_min": 1800,
           "precision": 1.0, "recall": 1.0}
seq_end = max(e["seq"] for e in events) + 1
events.append({"v": V, "seq": seq_end, "t": events[-1]["t"], "type": "sim_ended", "summary": summary})

(OUT / "city.json").write_text(json.dumps(city, indent=1))
with open(OUT / "corridor_cut.jsonl", "w") as f:
    f.write(json.dumps({"type": "city", **city}) + "\n")
    for e in events:
        f.write(json.dumps(e) + "\n")
print(f"city: {len(SENSORS)} sensors, {len(links)} links, {len(segments)} segments")
print(f"events: {len(events)}; isolated zones: { {k: len(v) for k, v in isolated_zones.items()} }")
print("blind segments:", [s for s, st in seg_state.items() if st == 'blind'])
