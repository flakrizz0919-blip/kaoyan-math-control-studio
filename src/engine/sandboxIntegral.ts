import type { Point, Range, Series } from '../types'
import { linspace, parametricSurface } from './mathEval'

export type IntegralMode = 'cartesian-x' | 'cartesian-y' | 'polar'
export interface DoubleIntegralOptions {
  mode: IntegralMode
  outer: Range
  lower: (outer: number) => number
  upper: (outer: number) => number
  integrand: (first: number, second: number) => number
  integrandKind?: 'cartesian' | 'polar'
  boundaryLabels?: [string, string]
}

/** Gauss–Legendre roots and weights on [-1,1]. Only the two fixed orders are used. */
function legendreRule(order: number) {
  const nodes: { node: number; weight: number }[] = []
  for (let k = 1; k <= order / 2; k++) {
    let root = Math.cos(Math.PI * (k - 0.25) / (order + 0.5))
    let derivative = 0
    for (let iteration = 0; iteration < 16; iteration++) {
      let previous = 1, current = root
      for (let degree = 2; degree <= order; degree++) {
        const next = ((2 * degree - 1) * root * current - (degree - 1) * previous) / degree
        previous = current
        current = next
      }
      derivative = order * (previous - root * current) / (1 - root * root)
      const delta = current / derivative
      root -= delta
      if (Math.abs(delta) < 2e-16) break
    }
    const weight = 2 / ((1 - root * root) * derivative * derivative)
    nodes.push({ node: -root, weight }, { node: root, weight })
  }
  return nodes.sort((a, b) => a.node - b.node)
}

// The sine substitution clusters open nodes near curved/singular endpoints.
function compositeRule(order: number, panels: number) {
  const base = legendreRule(order)
  return Array.from({ length: panels }, (_, panel) => base.map(({ node, weight }) => {
    const t = (panel + (1 + node) / 2) / panels
    return { t: Math.sin(Math.PI * t / 2) ** 2, weight: weight * Math.PI * Math.sin(Math.PI * t) / (4 * panels) }
  })).flat()
}
const coarseRule = compositeRule(16, 2), fineRule = compositeRule(24, 3), refinedRule = compositeRule(24, 6)

export function evaluateDoubleIntegral(options: DoubleIntegralOptions) {
  const { mode, outer: [a, b], integrand } = options
  const span = b - a
  if (!(span > 0 && Number.isFinite(span))) throw new RangeError('外层积分上限须大于下限，且区间有限')
  const polar = mode === 'polar'
  function section(t: number) {
    const outer = t === 1 ? b : a + span * t
    let lower = options.lower(outer)
    const upper = options.upper(outer)
    const tolerance = 32 * Number.EPSILON * Math.max(1, Math.abs(upper), Math.abs(lower))
    if (!Number.isFinite(upper - lower) || upper < lower - tolerance)
      throw new RangeError('内层边界须为有限实数，且上界须大于或等于下界')
    if (polar && lower < -tolerance) throw new RangeError('极坐标区域的半径须为非负数')
    if (polar) lower = Math.max(0, lower)
    const width = Math.max(0, upper - lower)
    const cos = polar ? Math.cos(outer) : 0, sin = polar ? Math.sin(outer) : 0
    function xy(inner: number): Point {
      if (polar) return { x: inner * cos, y: inner * sin }
      return mode === 'cartesian-x' ? { x: outer, y: inner } : { x: inner, y: outer }
    }
    function height(inner: number, p: Point) {
      return polar && options.integrandKind === 'polar' ? integrand(inner, outer) : integrand(p.x, p.y)
    }
    return { lower, width, xy, height }
  }
  function quadrature(rule: typeof fineRule) {
    let value = 0, area = 0, magnitude = 0
    for (const u of rule) {
      const slice = section(u.t)
      if (!slice.width) continue
      const scale = span * u.weight * slice.width
      for (const v of rule) {
        const inner = slice.lower + slice.width * v.t
        const weight = scale * v.weight * (polar ? inner : 1)
        const contribution = weight * slice.height(inner, slice.xy(inner))
        if (!Number.isFinite(contribution)) throw new RangeError('积分域内出现非有限函数值，请检查表达式与边界')
        value += contribution
        area += weight
        magnitude += Math.abs(contribution)
      }
    }
    if (![area, value, magnitude].every(Number.isFinite)) throw new RangeError('积分结果超出数值范围')
    return { value, area, magnitude }
  }
  const estimate = (coarse: number, fine: number, size: number) =>
    Math.max(Math.abs(coarse - fine), 8 * Number.EPSILON * size)
  let coarse = quadrature(coarseRule), fine = quadrature(fineRule)
  const precise = () => estimate(coarse.value, fine.value, fine.magnitude) <= 1e-8 * (1 + Math.abs(fine.value))
    && estimate(coarse.area, fine.area, fine.area) <= 1e-8 * (1 + fine.area)
    && Math.abs(coarse.magnitude - fine.magnitude) <= 1e-6 * (1 + fine.magnitude)
  if (!precise()) { coarse = fine; fine = quadrature(refinedRule) }

  const geometry = (u: number, v: number) => {
    const slice = section(u), inner = slice.lower + slice.width * v
    return slice.xy(inner)
  }
  const surface = parametricSurface((u, v) => {
    const slice = section(u), inner = slice.lower + slice.width * v
    const p = slice.xy(inner)
    return { ...p, z: slice.height(inner, p) }
  }, [0, 1], [0, 1], 51, '积分域上的曲面')
  const grid = linspace(0, 1, 241)
  const lowerEdge = grid.map(u => geometry(u, 0)), upperEdge = grid.map(u => geometry(u, 1))
  const labels = options.boundaryLabels ?? ['内层下界', '内层上界']
  const boundarySeries: Series[] = [
    { label: labels[0], segments: [lowerEdge] },
    { label: labels[1], segments: [upperEdge] },
  ]
  // Full turns meet on a seam inside the region. Open sectors and strips have end caps.
  const sameEdge = (edge: Point[]) => {
    const first = edge[0], last = edge[edge.length - 1]
    return Math.hypot(first.x - last.x, first.y - last.y) <= 1e-12 * (1 + Math.hypot(first.x, first.y))
  }
  if (!(polar && sameEdge(lowerEdge) && sameEdge(upperEdge))) {
    boundarySeries.push({ label: '端点边界', segments: [[lowerEdge[0], upperEdge[0]], [lowerEdge.at(-1)!, upperEdge.at(-1)!]] })
  }
  const hatching: Series = { label: '积分区域 D', segments: linspace(0, 1, 33).slice(1, -1)
    .map(u => [geometry(u, 0), geometry(u, 1)]) }
  return {
    value: fine.value, area: fine.area, estimatedError: estimate(coarse.value, fine.value, fine.magnitude),
    areaError: estimate(coarse.area, fine.area, fine.area), reliable: precise(),
    multipleTurns: polar && span > 2 * Math.PI * (1 + 8 * Number.EPSILON),
    surfaceView: { kind: 'surface' as const, surfaces: [surface], paths: [], stationary: [], contours: [] },
    domainSeries: [...boundarySeries, hatching], boundarySeries, hatching,
    outline: [...lowerEdge, ...upperEdge.slice().reverse()],
  }
}
