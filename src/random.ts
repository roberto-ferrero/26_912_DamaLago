/** Deterministic generator, so that every load builds exactly the same scene. */
export function random(seed: number) {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    range: (a: number, b: number) => a + (b - a) * next(),
    spread: (a: number) => (next() + next() - 1) * a,
    pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]
  }
}
export type Random = ReturnType<typeof random>

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Piecewise linear lookup through [x, y] pairs sorted by x. */
export function curve(points: readonly (readonly [number, number])[], x: number) {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]
    if (x <= x1) {
      const [x0, y0] = points[i - 1]
      return y0 + (y1 - y0) * smooth(x0, x1, x)
    }
  }
  return points[points.length - 1][1]
}
