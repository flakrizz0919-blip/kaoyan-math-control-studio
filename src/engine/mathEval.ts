import type { Point, Point3, Range, Surface } from '../types'

export function linspace(start: number, end: number, count = 201): number[] {
  if (!Number.isInteger(count) || count < 2 || !Number.isFinite(start) || !Number.isFinite(end))
    throw new RangeError('A finite interval and at least two samples are required')
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? end : start + ((end - start) * i) / (count - 1),
  )
}
const valid = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y)

function splitSamples<P extends Point>(
  ts: number[],
  fn: (t: number) => P,
  breaks: number[],
  jump?: (a: number, b: number, u: P, v: P) => boolean,
) {
  const segments: P[][] = []
  let line: P[] = []
  let previous = NaN
  for (const t of ts) {
    const point = fn(t)
    if (
      !valid(point) ||
      breaks.some((c) => Math.min(previous, t) < c && c <= Math.max(previous, t)) ||
      (line.length && jump?.(previous, t, line[line.length - 1], point))
    ) {
      if (line.length) segments.push(line)
      line = []
    }
    if (valid(point)) line.push(point)
    previous = t
  }
  if (line.length) segments.push(line)
  return segments
}

/** Explicit breaks handle known poles and seams. Midpoint refinement detects unannounced jumps:
 * a continuous segment shrinks under bisection, a finite jump persists, and a pole grows. */
export function sampleCartesian(
  f: (x: number) => number,
  range: Range,
  samples = 301,
  breaks: number[] = [],
): Point[][] {
  function discontinuous(a: number, b: number, left: Point, right: Point) {
    let lo = left.y,
      hi = right.y
    const original = Math.abs(hi - lo)
    if (original <= 1e-11 * (1 + Math.max(Math.abs(lo), Math.abs(hi)))) return false
    for (let depth = 0; depth < 14; depth++) {
      const mid = (a + b) / 2,
        y = f(mid)
      if (!Number.isFinite(y)) return true
      const dl = Math.abs(y - lo),
        dr = Math.abs(hi - y)
      if (Math.max(dl, dr) < 0.55 * original) return false
      if (dl > dr) {
        b = mid
        hi = y
      } else {
        a = mid
        lo = y
      }
    }
    return Math.abs(hi - lo) >= 0.8 * original
  }
  return splitSamples(linspace(...range, samples), (x) => ({ x, y: f(x) }), breaks, discontinuous)
}
export function sampleParametric<P extends Point>(
  f: (t: number) => P,
  range: Range,
  samples = 301,
  breaks: number[] = [],
) {
  return splitSamples(linspace(...range, samples), (t) => ({ ...f(t), t }), breaks)
}
export function samplePolar(
  r: (theta: number) => number,
  range: Range,
  samples = 301,
  breaks: number[] = [],
) {
  return sampleParametric(
    (theta) => {
      const radius = r(theta)
      return { x: radius * Math.cos(theta), y: radius * Math.sin(theta), theta, r: radius }
    },
    range,
    samples,
    breaks,
  )
}
export function surfaceGrid(
  f: (x: number, y: number) => number,
  xs: Range,
  ys: Range,
  size = 41,
  label = 'z',
): Surface {
  return parametricSurface((x, y) => ({ x, y, z: f(x, y) }), xs, ys, size, label)
}
export function parametricSurface(
  f: (u: number, v: number) => Point3,
  us: Range,
  vs: Range,
  size = 41,
  label = 'z',
): Surface {
  const u = linspace(...us, size)
  return {
    label,
    rows: linspace(...vs, size).map((v) =>
      u.map((t) => {
        const p = f(t, v)
        return valid(p) && Number.isFinite(p.z) ? p : null
      }),
    ),
  }
}
/** Marching squares, with a bilinear asymptotic decider for ambiguous saddle cells. */
export function contourGrid(surface: Surface, level: number): Point[][] {
  const segments: Point[][] = []
  const rows = surface.rows
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < rows[j].length; i++) {
      const corners = [rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1]]
      if (corners.some((p) => !p)) continue
      const p = corners as Point3[],
        hits: Point[] = []
      for (let k = 0; k < 4; k++) {
        const a = p[k],
          b = p[(k + 1) % 4]
        if (a.z >= level === b.z >= level) continue
        const t = (level - a.z) / (b.z - a.z)
        hits.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })
      }
      if (hits.length === 2) segments.push(hits)
      if (hits.length === 4) {
        const det = (p[0].z - level) * (p[2].z - level) - (p[1].z - level) * (p[3].z - level)
        if (det >= 0) segments.push([hits[0], hits[1]], [hits[2], hits[3]])
        else segments.push([hits[0], hits[3]], [hits[1], hits[2]])
      }
    }
  return segments
}
export function implicitContour(
  f: (x: number, y: number) => number,
  xs: Range,
  ys: Range,
  level = 0,
  size = 61,
) {
  return contourGrid(surfaceGrid(f, xs, ys, size), level)
}
export function project3D(
  p: Point3,
  azimuth = Math.PI / 4,
  elevation = Math.asin(1 / Math.sqrt(3)),
): Point & { depth: number } {
  const u = p.x * Math.cos(azimuth) + p.y * Math.sin(azimuth)
  return {
    x: -p.x * Math.sin(azimuth) + p.y * Math.cos(azimuth),
    y: p.z * Math.cos(elevation) - u * Math.sin(elevation),
    depth: u * Math.cos(elevation) + p.z * Math.sin(elevation),
  }
}
export function integrate(f: (x: number) => number, a: number, b: number, panels = 96) {
  const n = 2 * Math.max(1, Math.ceil(panels / 2)),
    h = (b - a) / n
  let sum = f(a) + f(b)
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(a + i * h)
  return (sum * h) / 3
}
