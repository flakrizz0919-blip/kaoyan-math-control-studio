import type { Point, Point3, Range, Surface } from '../types'

export function linspace(start: number, end: number, count = 201): number[] {
  if (!Number.isInteger(count) || count < 2 || !Number.isFinite(start) || !Number.isFinite(end))
    throw new RangeError('A finite interval and at least two samples are required')
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? end : start + ((end - start) * i) / (count - 1),
  )
}
const valid = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y)

export interface SamplingOptions {
  extendParameterDomain?: boolean
  width?: number
  gesture?: boolean
  visibleX?: Range
  yBounds?: Range
  knots?: number[]
  omitSeams?: boolean
  /** A periodic seam can be tested in constant time, even millions of periods from zero. */
  period?: { offset: number; step: number }
}

function adaptivePath<P extends Point>(
  evaluate: (t: number) => P, range: Range, count: number, breaks: number[],
  options: SamplingOptions, plane: boolean,
): P[][] {
  const cap = plane ? 6000 : 8000
  const base = Math.min(Math.floor(cap / 2), Math.max(count, plane ? 801 : 601))
  const step = (range[1] - range[0]) / (base - 1)
  const seeds = new Set(linspace(...range, base))
  const insert = (t: number) => { if (seeds.size < cap && t >= range[0] && t <= range[1]) seeds.add(t) }
  for (const t of options.knots ?? []) insert(t)
  const seams = [...new Set(breaks)].sort((a, b) => a - b)
  for (const b of seams) {
    insert(b)
    for (const scale of [0.25, 0.03, 0.002]) { insert(b - step * scale); insert(b + step * scale) }
  }
  const poles = new Set(options.omitSeams ? seams : [])
  const sample = (t: number) => {
    const point = evaluate(t)
    return poles.has(t) ? { ...point, y: NaN } : point
  }
  const ts = [...seeds].sort((a, b) => a - b)
  const width = Math.max(100, options.width ?? 800)
  const xScale = options.visibleX ? options.visibleX[1] - options.visibleX[0] : plane ? 4 : range[1] - range[0]
  const yScale = options.yBounds && options.yBounds[1] - options.yBounds[0]
  const tolerance = (options.gesture ? 0.8 : 0.35) / width
  const segments: P[][] = []
  let line: P[] = [], budget = cap - ts.length
  const split = () => { if (line.length) segments.push(line); line = [] }
  const emit = (p: P) => { if (valid(p)) line.push(p); else split() }
  function interval(a: number, b: number, u: P, v: P, depth: number) {
    const mid = a + (b - a) / 2
    if (mid === a || mid === b) { emit(v); return }
    const m = sample(mid)
    if (plane && options.visibleX && (Math.min(u.x, m.x, v.x) > options.visibleX[1] ||
      Math.max(u.x, m.x, v.x) < options.visibleX[0])) { emit(v); return }
    if (options.yBounds && (Math.min(u.y, m.y, v.y) > options.yBounds[1] ||
      Math.max(u.y, m.y, v.y) < options.yBounds[0])) { emit(v); return }
    const scale = yScale || Math.max(1, Math.min(Math.abs(u.y), Math.abs(v.y)))
    const error = Math.max(Math.abs(m.y - (u.y / 2 + v.y / 2)) / scale,
      plane ? Math.abs(m.x - (u.x / 2 + v.x / 2)) / xScale : 0)
    const finiteCount = Number(valid(u)) + Number(valid(v)) + Number(valid(m))
    const refine = finiteCount > 0 && (finiteCount < 3 || error > tolerance)
    if (refine && budget > 0 && depth < (plane ? 6 : 8)) {
      budget--
      interval(a, mid, u, m, depth + 1)
      interval(mid, b, m, v, depth + 1)
      return
    }
    if (!valid(m)) split()
    // A jump retains its full height on one half under repeated bisection.
    const nearMagnitude = Math.min(Math.abs(u.y), Math.abs(v.y))
    const farMagnitude = Math.max(Math.abs(u.y), Math.abs(v.y))
    const approachesPole = u.y * v.y > 0 && farMagnitude > 32 * nearMagnitude &&
      Math.abs(m.y) > 1.25 * nearMagnitude && Math.abs(m.y) < 0.8 * farMagnitude
    if (!plane && !approachesPole && finiteCount === 3 && error > tolerance) {
      let left = a, right = b, lo = u.y, hi = v.y
      const original = Math.abs(hi - lo)
      if (original > scale * tolerance) {
        for (let i = 0; i < 7; i++) {
          const t = (left + right) / 2, y = evaluate(t).y
          if (!Number.isFinite(y)) { split(); break }
          if (Math.abs(y - lo) > Math.abs(hi - y)) { right = t; hi = y }
          else { left = t; lo = y }
          if (Math.abs(hi - lo) < 0.75 * original) break
          if (i === 6) split()
        }
      }
    }
    emit(v)
  }
  let previous = sample(ts[0])
  emit(previous)
  const period = options.period
  let seamIndex = 0
  for (let i = 1; i < ts.length; i++) {
    const a = ts[i - 1], b = ts[i], next = sample(b)
    while (seamIndex < seams.length && seams[seamIndex] <= a) seamIndex++
    if (seams[seamIndex] <= b || (period &&
      Math.floor((a - period.offset) / period.step) !== Math.floor((b - period.offset) / period.step))) {
      split(); emit(next)
    } else interval(a, b, previous, next, 0)
    previous = next
  }
  split()
  return segments
}

export function sampleCartesian(f: (x: number) => number, range: Range, samples = 601,
  breaks: number[] = [], options: SamplingOptions = {}): Point[][] {
  return adaptivePath(x => ({ x, y: f(x) }), range, samples, breaks, options, false)
}
export function sampleParametric<P extends Point>(f: (t: number) => P, range: Range, samples = 801,
  breaks: number[] = [], options: SamplingOptions = {}) {
  return adaptivePath(t => ({ ...f(t), t }), range, samples, breaks, options, true)
}
export function samplePolar(r: (theta: number) => number, range: Range, samples = 801,
  breaks: number[] = [], options: SamplingOptions = {}) {
  return sampleParametric(theta => {
    const radius = r(theta)
    return { x: radius * Math.cos(theta), y: radius * Math.sin(theta), theta, r: radius }
  }, range, samples, breaks, options)
}
export function surfaceGrid(
  f: (x: number, y: number) => number,
  xs: Range,
  ys: Range,
  size = 55,
  label = 'z',
): Surface {
  return parametricSurface((x, y) => ({ x, y, z: f(x, y) }), xs, ys, size, label)
}
export function parametricSurface(
  f: (u: number, v: number) => Point3,
  us: Range,
  vs: Range,
  size = 55,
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
type ContourCrossing = (a: Point3, b: Point3, candidate: Point) => Point | null
export function contourGrid(surface: Surface, level: number, verifyCrossing?: ContourCrossing): Point[][] {
  const segments: Point[][] = []
  const connect = (a: Point | null, b: Point | null) => { if (a && b) segments.push([a, b]) }
  const rows = surface.rows
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < rows[j].length; i++) {
      const corners = [rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1]]
      if (corners.some((p) => !p)) continue
      const p = corners as Point3[],
        hits: (Point | null)[] = []
      for (let k = 0; k < 4; k++) {
        const a = p[k],
          b = p[(k + 1) % 4]
        if (a.z >= level === b.z >= level) continue
        const t = (level - a.z) / (b.z - a.z)
        const candidate = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
        hits.push(verifyCrossing ? verifyCrossing(a, b, candidate) : candidate)
      }
      if (hits.length === 2) connect(hits[0], hits[1])
      if (hits.length === 4) {
        const det = (p[0].z - level) * (p[2].z - level) - (p[1].z - level) * (p[3].z - level)
        if (det >= 0) { connect(hits[0], hits[1]); connect(hits[2], hits[3]) }
        else { connect(hits[0], hits[3]); connect(hits[1], hits[2]) }
      }
    }
  return segments
}
export function implicitContour(
  f: (x: number, y: number) => number,
  xs: Range,
  ys: Range,
  level = 0,
  size = 81,
  verifyCrossing?: ContourCrossing,
) {
  return contourGrid(surfaceGrid(f, xs, ys, size), level, verifyCrossing)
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
