import type { Point, Point3, Range, Series } from '../types'
import { implicitContour } from './mathEval'
export * from './sandboxIntegral'
export * from './sandboxOde'
export * from './sandboxAlgebra'
export * from './sandboxTransfer'

/** Compare independent left and right stencils so a corner cannot produce a spurious tangent. */
export function numericalDerivative1D(f: (x: number) => number, x: number, order: 1 | 2): number {
  const center = f(x)
  if (!Number.isFinite(center)) return NaN
  const ulp = 2 ** (Math.floor(Math.log2(Math.abs(x) || 1)) - 52)
  let h = Math.max(2 ** -9, 16 * ulp)
  let previous = NaN
  for (let iteration = 0; iteration < 32 && h >= 2 * ulp && x + h !== x; iteration++, h /= 2) {
    const l = f(x - h), ll = f(x - 2 * h), r = f(x + h), rr = f(x + 2 * h)
    if (![l, ll, r, rr].every(Number.isFinite)) {
      if (x && h > Math.abs(x)) h = Math.abs(x) / 2
      continue
    }
    const left = (4 * (center - l) - (center - ll)) / (2 * h)
    const right = (4 * (r - center) - (rr - center)) / (2 * h)
    const slope = (left + right) / 2
    const noise = Math.max(Math.abs(l), Math.abs(r), Math.abs(center)) * Number.EPSILON
    if (Math.abs(left - right) > 2e-6 * (1 + Math.abs(slope)) + 4 * noise / h) {
      if (x && h > Math.abs(x)) h = Math.abs(x) / 2
      continue
    }
    let estimate = ((8 * (r - l)) - (rr - ll)) / (12 * h)
    let roundoff = noise / h
    if (order === 2) {
      const left2 = ((ll - l) - (l - center)) / h / h
      const right2 = ((rr - r) - (r - center)) / h / h
      const second = ((r - center) - (center - l)) / h / h
      roundoff /= h
      if (Math.abs(left2 - right2) > 1e-3 * (1 + Math.abs(second)) + 8 * roundoff) continue
      estimate = (16 * second - ((rr - center) - (center - ll)) / h / h) / 12
    }
    const scale = 1 + Math.abs(estimate)
    if (Number.isFinite(estimate) && roundoff < 0.01 * scale && Math.abs(estimate - previous) <= 2e-7 * scale + 8 * roundoff) return estimate
    previous = estimate
  }
  return NaN
}

function extrapolateLimit(values: number[]) {
  if (values.slice(-3).every(v => v === Infinity)) return Infinity
  if (values.slice(-3).every(v => v === -Infinity)) return -Infinity
  const [a, b, c, d] = values.slice(-4)
  if (![a, b, c, d].every(Number.isFinite)) return NaN
  const delta = d - c, previous = c - b, tol = 2e-7 * (1 + Math.abs(d))
  if (Math.abs(delta) <= tol && Math.abs(previous) <= 12 * tol) return d
  const ratio = delta / previous, priorRatio = previous / (b - a)
  if (ratio > 0 && ratio < 0.97 && Math.abs(ratio - priorRatio) < 0.05 * ratio) {
    return d + delta * ratio / (1 - ratio)
  }
  if (ratio >= 0.999 && priorRatio >= 0.999 && Math.sign(d) === Math.sign(delta)) {
    return Math.sign(delta) * Infinity
  }
  return NaN
}

function oneSidedLimit(f: (x: number) => number, x: number, direction: number) {
  const unit = Math.max(1, 32 * Number.EPSILON * Math.abs(x) * 1e7)
  // Interlaced offsets keep reciprocal oscillations from landing on the same phase at every scale.
  const tracks = [1, Math.SQRT1_2, Math.sqrt(3) / 3].map(factor =>
    Array.from({ length: 6 }, (_, i) => f(x + direction * unit * factor * 10 ** (-2 - i))))
  const estimates = tracks.map(extrapolateLimit)
  if (estimates.every(v => v === Infinity)) return Infinity
  if (estimates.every(v => v === -Infinity)) return -Infinity
  const width = (values: number[]) => Math.max(...values) - Math.min(...values)
  const middle = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)]
  const latest = tracks.map(values => values[5])
  if (!latest.every(Number.isFinite)) return NaN
  const center = middle(latest), tolerance = 2e-7 * (1 + Math.abs(center))
  if (estimates.every(Number.isFinite) && width(estimates) <= 4 * tolerance) return middle(estimates)
  // Decaying oscillations can approach a common value without a monotone extrapolation.
  const tail = tracks.flatMap(values => values.slice(-2))
  const prior = tracks.flatMap(values => values.slice(-3, -1))
  if (width(latest) <= tolerance && width(tail) <= 12 * tolerance && width(tail) <= width(prior) / 3) return center
  return NaN
}

export function analyzePoint1D(f: (x: number) => number, x0: number, tangentHalfWidth = 1) {
  const value = f(x0), firstDerivative = numericalDerivative1D(f, x0, 1), secondDerivative = numericalDerivative1D(f, x0, 2)
  const leftLimit = oneSidedLimit(f, x0, -1), rightLimit = oneSidedLimit(f, x0, 1)
  let limitKind: 'finite' | 'jump' | 'divergent' | 'undetermined'
  if (Number.isNaN(leftLimit) || Number.isNaN(rightLimit)) limitKind = 'undetermined'
  else if (!Number.isFinite(leftLimit) || !Number.isFinite(rightLimit)) limitKind = 'divergent'
  else if (Math.abs(leftLimit - rightLimit) > 1e-6 * (1 + Math.abs(leftLimit) + Math.abs(rightLimit))) limitKind = 'jump'
  else limitKind = 'finite'
  const segment = [-tangentHalfWidth, tangentHalfWidth].map(h => ({ x: x0 + h, y: value + firstDerivative * h }))
  const tangent: Series = { label: '切线', segments: segment.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)) ? [segment] : [] }
  return { value, firstDerivative, secondDerivative, leftLimit, rightLimit, limitKind, tangent }
}

export function sampleImplicitSandbox(f: (x: number, y: number) => number, xRange: Range, yRange: Range): Series {
  if ([xRange, yRange].some(([a, b]) => !(a < b && Number.isFinite(b - a)))) throw new RangeError('隐函数绘图区间须有限且递增')
  function verify(a: Point3, b: Point3, candidate: Point) {
    if (a.z === 0) return { x: a.x, y: a.y }
    if (b.z === 0) return { x: b.x, y: b.y }
    let left: Point = a, right: Point = b
    // Genuine roots reduce the scalar residual as the bracket shrinks. Jumps and poles
    // may change sign too. Compare with the endpoint on the same side of zero.
    for (let iteration = 0; iteration < 16; iteration++) {
      const p = iteration ? { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 } : candidate
      const value = f(p.x, p.y)
      if (!Number.isFinite(value)) return null
      const onLeft = (a.z < 0) === (value < 0)
      if (value === 0 || Math.abs(value) < 0.02 * Math.abs(onLeft ? a.z : b.z)) return p
      if (onLeft) left = p
      else right = p
    }
    return null
  }
  return { label: 'F(x, y) = 0', segments: implicitContour(f, xRange, yRange, 0, 120, verify) }
}
