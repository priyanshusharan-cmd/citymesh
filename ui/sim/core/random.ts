export function noise(...keys: number[]) {
  let h = 2166136261;
  for (const x of keys) {
    h = Math.imul(h ^ x, 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
