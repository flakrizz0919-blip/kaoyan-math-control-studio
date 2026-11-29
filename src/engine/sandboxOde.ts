import type { Point, Range, Series } from '../types'
import { linspace } from './mathEval'

type State = [number, number]
type System = (x: number, y: number, v: number) => State
export interface OdeSample extends Point { v: number }

function checkRange(range: Range) {
  const span = range[1] - range[0]
  if (!(span > 0 && Number.isFinite(span))) throw new RangeError('绘图区间须有限，且上限大于下限')
}

function rk4(rhs: System, x: number, y: number, v: number, h: number): State {
  const [a, av] = rhs(x, y, v)
  const [b, bv] = rhs(x + h / 2, y + a * h / 2, v + av * h / 2)
  const [c, cv] = rhs(x + h / 2, y + b * h / 2, v + bv * h / 2)
  const [d, dv] = rhs(x + h, y + c * h, v + cv * h)
  return [y + h * (a + 2 * b + 2 * c + d) / 6, v + h * (av + 2 * bv + 2 * cv + dv) / 6]
}

/** Step doubling controls local error. Both time directions use the same acceptance criteria. */
function integrateBranch(rhs: System, initial: OdeSample, end: number, span: number) {
  const points: OdeSample[] = []
  let { x, y, v } = initial
  const sign = Math.sign(end - x), maxStep = span / 360
  const magnitudeLimit = 1e6 * Math.max(1, Math.abs(y), Math.abs(v))
  let step = maxStep
  for (let attempt = 0; attempt < 5000 && sign * (end - x) > 0; attempt++) {
    const h = sign * Math.min(step, Math.abs(end - x))
    if (x + h === x || step < maxStep * 1e-12) break
    const full = rk4(rhs, x, y, v, h)
    const half = rk4(rhs, x, y, v, h / 2)
    const fine = rk4(rhs, x + h / 2, ...half, h / 2)
    const error = Math.max(
      Math.abs(full[0] - fine[0]) / (1 + Math.abs(fine[0])),
      Math.abs(full[1] - fine[1]) / (1 + Math.abs(fine[1])),
    )
    if (!Number.isFinite(error) || error > 1e-8) {
      step = Math.abs(h) / 2
      continue
    }
    // Richardson correction of the two half steps.
    y = fine[0] + (fine[0] - full[0]) / 15
    v = fine[1] + (fine[1] - full[1]) / 15
    if (![y, v].every(n => Number.isFinite(n) && Math.abs(n) <= magnitudeLimit)) break
    x = Math.abs(h) === Math.abs(end - x) ? end : x + h
    points.push({ x, y, v })
    step = Math.min(maxStep, error < 3e-10 ? step * 2 : step)
  }
  return { points, complete: x === end }
}

function solveTrajectory(rhs: System, initial: OdeSample, xRange: Range) {
  checkRange(xRange)
  if (![initial.x, initial.y, initial.v].every(Number.isFinite)) throw new RangeError('初值须为有限实数')
  if (initial.x < xRange[0] || initial.x > xRange[1]) throw new RangeError('初始 x₀ 须在求解区间内')
  if (!rhs(initial.x, initial.y, initial.v).every(Number.isFinite)) throw new RangeError('初始点处的微分方程无定义')
  const span = xRange[1] - xRange[0]
  const left = integrateBranch(rhs, initial, xRange[0], span), right = integrateBranch(rhs, initial, xRange[1], span)
  const points = [...left.points.reverse(), initial, ...right.points]
  const indices = new Set([0, Math.round((points.length - 1) / 4), left.points.length,
    Math.round((points.length - 1) / 2), Math.round(3 * (points.length - 1) / 4), points.length - 1])
  const samples = [...indices].sort((a, b) => a - b).map(i => points[i])
  return { points, samples, complete: left.complete && right.complete }
}

export function slopeField(f: (x: number, y: number) => number, xRange: Range, yRange: Range): Series {
  checkRange(xRange)
  checkRange(yRange)
  const dx = (xRange[1] - xRange[0]) / 25, dy = (yRange[1] - yRange[0]) / 17
  const segments: Point[][] = []
  for (const x of linspace(xRange[0] + dx / 2, xRange[1] - dx / 2, 25)) {
    for (const y of linspace(yRange[0] + dy / 2, yRange[1] - dy / 2, 17)) {
      const slope = f(x, y)
      if (!Number.isFinite(slope)) continue
      const angle = Math.atan2(slope * dx, dy)
      const hx = 0.34 * dx * Math.cos(angle), hy = 0.34 * dy * Math.sin(angle)
      segments.push([{ x: x - hx, y: y - hy }, { x: x + hx, y: y + hy }])
    }
  }
  return { label: '方向场', segments }
}

export function solveFirstOrderOde(f: (x: number, y: number) => number, initialValues: readonly Point[],
  xRange: Range, yRange: Range) {
  if (initialValues.length < 1 || initialValues.length > 5) throw new RangeError('请提供 1 至 5 组初值')
  const rhs: System = (x, y) => [f(x, y), 0]
  const trajectories = initialValues.map(p => solveTrajectory(rhs, { ...p, v: 0 }, xRange))
  const solutionSeries: Series[] = trajectories.map(({ points }, i) => ({
    label: 'y(' + initialValues[i].x + ') = ' + initialValues[i].y, segments: [points],
  }))
  return { solutionSeries, slopeField: slopeField(f, xRange, yRange), initialMarkers: initialValues.slice(),
    samples: trajectories.map(t => t.samples), complete: trajectories.every(t => t.complete) }
}

export function solveSecondOrderOde(f: (x: number, y: number, v: number) => number, initial: OdeSample, xRange: Range) {
  const { points, samples, complete } = solveTrajectory((x, y, v) => [v, f(x, y, v)], initial, xRange)
  const timeSeries: Series[] = [
    { label: 'y(x)', segments: [points] },
    { label: 'y′(x)', segments: [points.map(p => ({ x: p.x, y: p.v }))] },
  ]
  const phaseSeries: Series[] = [{ label: '相轨迹', segments: [points.map(p => ({ x: p.y, y: p.v, t: p.x }))] }]
  return { timeSeries, phaseSeries, initialMarker: { x: initial.y, y: initial.v, label: '初态' }, samples, complete }
}
