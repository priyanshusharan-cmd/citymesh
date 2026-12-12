type Point = { x: number; z: number };
export type Link = [number, number];

// Draw the short links that follow the parking lanes, then add only the
// shortest connections needed to join the remaining parts of the radio graph.
export function mapLinks(
  points: readonly Point[],
  edges: readonly Link[],
  isSensor: (id: number) => boolean,
  isDown: (id: number) => boolean,
): Link[] {
  const roots = points.map((_, id) => id);
  const rootOf = (id: number) => {
    while (roots[id] !== id) {
      roots[id] = roots[roots[id]];
      id = roots[id];
    }
    return id;
  };
  const local: Link[] = [];
  const remaining: { link: Link; length: number }[] = [];
  for (const link of edges) {
    const [i, j] = link;
    if (isDown(i) || isDown(j)) continue;
    const dx = Math.abs(points[i].x - points[j].x);
    const dz = Math.abs(points[i].z - points[j].z);
    const alongKerb = dz < 0.5 && dx < 6;
    const acrossStreet = dx < 2 && dz >= 8 && dz <= 14;
    if (isSensor(i) && isSensor(j) && (alongKerb || acrossStreet)) {
      roots[rootOf(i)] = rootOf(j);
      local.push(link);
    } else {
      remaining.push({ link, length: Math.hypot(dx, dz) });
    }
  }

  remaining.sort((a, b) => a.length - b.length);
  for (const { link } of remaining) {
    const a = rootOf(link[0]);
    const b = rootOf(link[1]);
    if (a === b) continue;
    roots[a] = b;
    local.push(link);
  }
  return local;
}
