import type {
  CartesianModel,
  EvaluationOptions,
  ModelsByKind,
  Parameters,
  Point,
  Point3,
  Range,
  Series,
  Surface,
} from '../types'
import type { SamplingOptions } from './mathEval'
import {
  contourGrid,
  integrate,
  linspace,
  parametricSurface,
  sampleCartesian,
  sampleParametric,
  samplePolar,
  surfaceGrid,
} from './mathEval'

const tau = 2 * Math.PI
const sinc = (x: number) => (x === 0 ? 1 : Math.sin(x) / x)
const safeDiv = (a: number, b: number) => (Math.abs(b) < 1e-13 ? NaN : a / b)
function realPower(x: number, a: number) {
  if (x === 0 && a === 0) return NaN
  if (x >= 0 || Number.isInteger(a)) return x ** a
  for (let q = 3; q <= 99; q += 2) {
    const n = Math.round(a * q)
    if (Math.abs(a * q - n) < 1e-12) return (n % 2 ? -1 : 1) * (-x) ** a
  }
  return NaN
}
// Cache integrals on a short, fixed lattice. Each viewport query then needs
// only a small Simpson panel for the residual interval, independent of |x|.
function partialIntegral(f: (x: number) => number) {
  const cumulative = [0], step = 0.125
  return (u: number) => {
    const index = Math.floor(u / step)
    for (let i = cumulative.length; i <= index; i++)
      cumulative.push(cumulative[i - 1] + integrate(f, (i - 1) * step, i * step, 8))
    return cumulative[index] + integrate(f, index * step, u, 6)
  }
}
function repeatedBreaks(range: Range, offset: number, period: number) {
  const start = Math.ceil((range[0] - offset) / period),
    end = Math.floor((range[1] - offset) / period)
  if (end - start > 1000) return []
  return Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => offset + (start + i) * period)
}
const taylorFunctions: Record<string, (x: number, a: number) => number> = {
  taylorSin: Math.sin,
  taylorCos: Math.cos,
  taylorExp: Math.exp,
  taylorLog: Math.log1p,
  taylorTan: Math.tan,
  taylorAtan: Math.atan,
  taylorPower: (x, a) => realPower(1 + x, a),
}
/** Taylor coefficients at c, stored in ascending order. Recurrences avoid finite differences. */
export function taylorCoefficients(model: CartesianModel, n: number, c = 0, alpha = 2) {
  if (!taylorFunctions[model]) throw new RangeError('Unknown Taylor model')
  const coef = [taylorFunctions[model](c, alpha)]
  for (let k = 1; k <= n; k++) {
    let next: number
    switch (model) {
      case 'taylorSin':
        next = k === 1 ? Math.cos(c) : -coef[k - 2] / (k * (k - 1))
        break
      case 'taylorCos':
        next = k === 1 ? -Math.sin(c) : -coef[k - 2] / (k * (k - 1))
        break
      case 'taylorExp':
        next = coef[k - 1] / k
        break
      case 'taylorLog':
        next = (-1) ** (k - 1) / (k * (1 + c) ** k)
        break
      case 'taylorPower':
        next = (coef[k - 1] * (alpha - k + 1)) / (k * (1 + c))
        break
      case 'taylorAtan':
        next =
          ((k === 1 ? 1 : 0) - 2 * c * (k - 1) * coef[k - 1] - (k >= 2 ? (k - 2) * coef[k - 2] : 0)) /
          (k * (1 + c * c))
        break
      default:
        next = ((k === 1 ? 1 : 0) + coef.reduce((s, v, i) => s + v * coef[k - 1 - i], 0)) / k
    }
    coef.push(next)
  }
  return coef
}
export interface CurveView {
  kind: 'curves'
  series: Series[]
  note?: string
  values?: Record<string, number | string>
}
export function cartesianLab(
  model: CartesianModel,
  p: Parameters,
  range: Range,
  count: number,
  label: string,
  options: SamplingOptions = {},
): CurveView {
  const { a = 1, k = 1, h = 0, C = 1, v = 0 } = p
  const curves: Series[] = []
  const add = (name: string, f: (x: number) => number, breaks: number[] = [], sampling: SamplingOptions = {}) =>
    curves.push({ label: name, segments: sampleCartesian(f, range, count, breaks, { ...options, ...sampling }) })
  const points = (name: string, pts: Point[]) =>
    curves.push({ label: name, style: 'points', segments: [pts] })
  const result: CurveView = { kind: 'curves', series: curves }
  if (model in taylorFunctions) {
    const coef = taylorCoefficients(model, p.n, p.center, p.alpha)
    const restricted = model === 'taylorLog' || model === 'taylorPower'
    const period = model === 'taylorTan' ? { offset: Math.PI / 2, step: Math.PI } : undefined
    const breaks = period ? repeatedBreaks(range, period.offset, period.step) : restricted ? [-1] : []
    add(label, x => restricted && x <= -1 ? NaN : model === 'taylorTan'
      ? safeDiv(Math.sin(x), Math.cos(x)) : taylorFunctions[model](x, p.alpha), breaks, { period, omitSeams: !!period })
    add('泰勒多项式', (x) => coef.reduceRight((s, v) => s * (x - p.center) + v, 0))
    return result
  }
  const basic: Partial<Record<CartesianModel, (x: number) => number>> = {
    power: (x) => realPower(x, p.alpha),
    rationalPower: (x) => realPower(x, p.num / p.den),
    exp: (x) => p.base ** x,
    naturalExp: Math.exp,
    log: (x) => Math.log(x) / Math.log(p.base),
    naturalLog: Math.log,
    sin: (x) => a * Math.sin(k * x),
    cos: (x) => a * Math.cos(k * x),
    tan: (x) => a * safeDiv(Math.sin(k * x), Math.cos(k * x)),
    sec: (x) => safeDiv(a, Math.cos(k * x)),
    cot: (x) => a * safeDiv(Math.cos(k * x), Math.sin(k * x)),
    csc: (x) => safeDiv(a, Math.sin(k * x)),
    asin: (x) => a * Math.asin(x),
    acos: (x) => a * Math.acos(x),
    atan: (x) => a * Math.atan(x),
    acot: (x) => a * Math.atan2(1, x),
    sinh: (x) => a * Math.sinh(x),
    cosh: (x) => a * Math.cosh(x),
    tanh: (x) => a * Math.tanh(x),
    asinh: (x) => a * Math.asinh(x),
    acosh: (x) => a * Math.acosh(x),
    atanh: (x) => a * Math.atanh(x),
    abs: (x) => Math.abs(x - h),
    sign: (x) => (x === h ? NaN : Math.sign(x - h)),
    floor: (x) => Math.floor(x - h),
    fraction: (x) => x - h - Math.floor(x - h),
    gaussian: (x) => Math.exp(-a * x * x),
    catenary: (x) => a * Math.cosh(x / a),
    powerExpX: (x) => (x > 0 ? Math.exp(a * x * Math.log(x)) : NaN),
    powerExpInv: (x) => (x > 0 ? Math.exp((a * Math.log(x)) / x) : NaN),
    expInv: (x) => (x === 0 ? NaN : Math.exp(a / x)),
    logisticJump: (x) => (x === 0 ? NaN : 1 / (1 + Math.exp(a / x))),
    flatBump: (x) => (x === 0 ? 0 : Math.exp(-a / (x * x))),
    witchRational: (x) => (a * x) / (1 + x * x),
  }
  if (basic[model]) {
    let breaks: number[] = []
    let period: SamplingOptions['period']
    if (model === 'floor' || model === 'fraction') period = { offset: h, step: 1 }
    if (model === 'tan' || model === 'sec') period = { offset: Math.PI / (2 * k), step: Math.abs(Math.PI / k) }
    if (model === 'cot' || model === 'csc') period = { offset: 0, step: Math.abs(Math.PI / k) }
    if (period) breaks = repeatedBreaks(range, period.offset, period.step)
    if (model === 'expInv' || model === 'logisticJump') breaks = [0]
    if (model === 'sign') {
      breaks = [h]
      points('跳点取值', [{ x: h, y: 0 }])
    }
    if ((model === 'power' && p.alpha <= 0) || (model === 'rationalPower' && p.num <= 0)) breaks = [0]
    if (model === 'log' && p.base === 1) result.note = '底数必须为正且不等于 1。'
    else add(label, basic[model], breaks, { period, omitSeams: ['tan', 'cot', 'sec', 'csc'].includes(model), knots: model === 'abs' ? [h] : [] })
    return result
  }
  switch (model) {
    case 'oscillation': {
      // Within each display column retain the extrema nearest its centre.
      // If individual periods are subpixel, their extrema outline the true envelope.
      const knots: number[] = []
      const columns = Math.min(900, Math.max(300, Math.ceil(options.width ?? 800)))
      for (const sign of [-1, 1]) {
        const lo = Math.max(0, Math.min(sign * range[0], sign * range[1]))
        const hi = Math.max(sign * range[0], sign * range[1])
        if (hi <= lo) continue
        const edges = linspace(lo, hi, columns + 1)
        for (let i = 1; i < edges.length; i++) {
          const left = edges[i - 1], right = edges[i]
          const first = Math.ceil((1 / right) / Math.PI - 0.5)
          const last = Math.floor((1 / left) / Math.PI - 0.5)
          const center = Math.floor((2 / (left + right)) / Math.PI - 0.5)
          const start = Math.max(first, Math.min(last - 1, center))
          for (let j = 0; j < 2 && j <= last - start; j++) {
            const x = 1 / ((start + j + 0.5) * Math.PI)
            if (x >= left && x <= right) knots.push(sign * x)
          }
        }
      }
      add(label, (x) => x === 0 ? 0 : x ** p.p * Math.sin(1 / x), [0], { knots })
      add('上包络', (x) => Math.abs(x) ** p.p)
      add('下包络', (x) => -(Math.abs(x) ** p.p))
      break
    }
    case 'dirichlet':
    case 'thomae': {
      const start = Math.max(0, range[0]), end = Math.min(1, range[1])
      if (start >= end) break
      const rats: Point[] = [],
        gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x)
      for (let q = 1; q <= p.q; q++)
        for (let m = Math.ceil(start * q); m <= end * q; m++)
          if (gcd(Math.abs(m), q) === 1) rats.push({ x: m / q, y: model === 'dirichlet' ? 1 : 1 / q })
      points('既约有理数样点', rats)
      points(
        '无理数样点',
        linspace(start, end, Math.max(601, count))
          .slice(0, -1)
          .map((x) => ({ x: x + (Math.SQRT2 * (end - start)) / (2 * Math.max(601, count)), y: 0 })),
      )
      result.note = '有限样点示意。最大分母限制有理样点的密度。'
      break
    }
    case 'gaussianIntegral':
    case 'sincIntegral': {
      const f =
        model === 'gaussianIntegral' ? (x: number) => Math.exp(-a * x * x) : (x: number) => sinc(a * x)
      const accumulated = partialIntegral(model === 'gaussianIntegral' ? t => Math.exp(-t * t) : sinc)
      add('变上限积分', (x) => {
        if (a === 0) return x
        if (model === 'gaussianIntegral') {
          const u = Math.min(Math.abs(x) * Math.sqrt(a), 8)
          return Math.sign(x) * accumulated(u) / Math.sqrt(a)
        }
        const u = Math.abs(a * x)
        if (u < 32) return Math.sign(x) * accumulated(u) / Math.abs(a)
        const inv = 1 / u, q = inv * inv
        const si = Math.PI / 2 - Math.cos(u) * inv * (1 - q * (2 - q * (24 - 720 * q)))
          - Math.sin(u) * q * (1 - q * (6 - q * (120 - 5040 * q)))
        return Math.sign(x) * si / Math.abs(a)
      })
      add('被积函数', f)
      break
    }
    case 'limitSinc':
      add(label, (x) => (x === 0 ? NaN : sinc(x)), [0])
      add('极限', () => 1)
      break
    case 'limitEuler':
      add(label, (x) => x < -1 || x > 0
        ? Math.exp(x * (x > 0 && x < 0.5 ? Math.log1p(x) - Math.log(x) : Math.log1p(1 / x)))
        : NaN, [-1, 0])
      add('极限', () => Math.E)
      break
    case 'limitLog':
    case 'limitCos': {
      const f = model === 'limitLog' ? Math.log1p : (x: number) => 2 * Math.sin(x / 2) ** 2
      const g = model === 'limitLog' ? (x: number) => x : (x: number) => (x * x) / 2
      add('原函数', f)
      add('等价无穷小', g)
      add('比值', (x) => (x === 0 ? NaN : f(x) / g(x)), [0])
      break
    }
    case 'odeLinear':
      add(label, (x) => a + C * Math.exp(-x))
      break
    case 'odeSeparable':
      add(label, (x) => C * Math.exp(a * x))
      break
    case 'odeSecond': {
      const b = p.zeta * p.wn,
        d = p.wn * Math.sqrt(Math.abs(1 - p.zeta * p.zeta))
      add(label, (x) => {
        if (p.zeta === 1) return Math.exp(-b * x) * (C + (v + b * C) * x)
        if (p.zeta > 1) {
          const A = (v + (b + d) * C) / (2 * d), B = C - A
          return (A === 0 ? 0 : A * Math.exp((-b + d) * x)) + (B === 0 ? 0 : B * Math.exp((-b - d) * x))
        }
        return Math.exp(-b * x) * (C * Math.cos(d * x) + ((v + b * C) * Math.sin(d * x)) / d)
      })
      break
    }
    case 'odeEuler':
      add(label, (x) => x * (C + v * Math.log(x)))
      break
    case 'integralZero':
    case 'integralInfinity': {
      const direction = model === 'integralZero' ? -1 : 1
      add(
        '截断积分',
        (x) => (x <= 0 || (direction === 1 ? x < 1 : x > 1)) ? NaN : direction * (p.p === 1 ? Math.log(x) : Math.expm1((1 - p.p) * Math.log(x)) / (1 - p.p)),
      )
      result.values = { convergence: (p.p - 1) * direction > 0 ? '收敛' : '发散' }
      break
    }
    case 'hook': {
      add(label, (x) => (x === 0 ? NaN : x + a / x), [0])
      add('斜渐近线 y=x', (x) => x)
      result.values = { extremumX: Number(Math.sqrt(a).toFixed(4)), extremumY: Number((2 * Math.sqrt(a)).toFixed(4)) }
      break
    }
  }
  return result
}
export function planeCurveLab(
  model: ModelsByKind['parametric'] | ModelsByKind['polar'],
  p: Parameters,
  range: Range,
  count: number,
  label: string,
  options: SamplingOptions = {},
): CurveView {
  const { a } = p
  const xs = options.extendParameterDomain === false ? undefined : options.visibleX, ys = options.yBounds
  if (xs && (model === 'cycloid' || model === 'tractrix')) {
    // Both monotone x(t) maps differ from a*t by at most a.
    range = [xs[0] / a - 1, xs[1] / a + 1]
  }
  if (xs && ys && (model === 'archimedes' || model === 'logSpiral')) {
    const nearest = (axis: Range) => Math.max(0, axis[0], -axis[1])
    const inner = Math.hypot(nearest(xs), nearest(ys))
    const outer = Math.hypot(Math.max(-xs[0], xs[1]), Math.max(-ys[0], ys[1]))
    if (model === 'archimedes') range = [inner / a, outer / a]
    else if (p.b !== 0) {
      const pixel = Math.max(xs[1] - xs[0], ys[1] - ys[0]) / Math.max(options.width ?? 800, 100)
      const t0 = Math.log(Math.max(pixel / 4, inner) / a) / p.b, t1 = Math.log(outer / a) / p.b
      range = [Math.min(t0, t1), Math.max(t0, t1)]
    }
  }
  let segments: Point[][]
  switch (model) {
    case 'cycloid':
      segments = sampleParametric(
        (t) => ({ x: a * (t - Math.sin(t)), y: a * (1 - Math.cos(t)) }),
        range,
        count, [], options,
      )
      break
    case 'astroid':
      segments = sampleParametric((t) => ({ x: a * Math.cos(t) ** 3, y: a * Math.sin(t) ** 3 }), range, count, [], options)
      break
    case 'folium': {
      const point = (t: number) => ({ x: safeDiv(3 * a * t, 1 + t ** 3), y: safeDiv(3 * a * t * t, 1 + t ** 3) })
      if (xs) {
        // Compactify both infinite tails at the origin and keep the original
        // rational parameter on every sample used by the probe.
        const knots = xs.filter(x => Math.abs(x) > 10 * a).map(x => Math.atan(-1 - a / x))
        segments = sampleParametric(u => point(Math.tan(u)), [-Math.PI / 2, Math.PI / 2], count,
          [-Math.PI / 4], { ...options, knots, omitSeams: true })
          .map(line => line.map(q => ({ ...q, t: Math.tan(q.t) })))
      } else segments = sampleParametric(point, range, count, [-1], { ...options, omitSeams: true })
      break
    }
    case 'tractrix':
      segments = sampleParametric((t) => ({ x: a * (t - Math.tanh(t)), y: a / Math.cosh(t) }), range, count, [], options)
      break
    default: {
      const r = (t: number) => {
        switch (model) {
          case 'cardioid':
            return a * (1 + Math.cos(t))
          case 'lemniscate':
            return a * Math.sqrt(Math.cos(2 * t) < -1e-14 ? NaN : Math.max(0, Math.cos(2 * t)))
          case 'rose':
            return a * Math.cos(p.n * t)
          case 'archimedes':
            return a * t
          case 'logSpiral':
            return a * Math.exp(p.b * t)
          case 'conic':
            return safeDiv(a, 1 + p.e * Math.cos(t))
        }
      }
      const breaks =
        model === 'conic' && p.e >= 1
          ? [1, -1].flatMap((sign) => repeatedBreaks(range, sign * Math.acos(-1 / p.e), tau))
          : []
      const knots = model === 'rose' ? repeatedBreaks(range, 0, Math.PI / (2 * p.n))
        : model === 'lemniscate' ? repeatedBreaks(range, Math.PI / 4, Math.PI / 2) : []
      segments = samplePolar(r, range, count, breaks, { ...options, knots, omitSeams: model === 'conic' })
    }
  }
  return { kind: 'curves', series: [{ label, segments }] }
}

export function surfaceLab(model: ModelsByKind['surface3d'], p: Parameters, options: EvaluationOptions = {}) {
  const { a = 1, b = 1, c = 1 } = p,
    size = options.gridSize ?? 55,
    extent = options.domain ?? [-3, 3]
  const surfaces: Surface[] = [],
    paths: Point3[][] = [],
    stationary: Point3[] = []
  let contourSurfaces: Surface[] = surfaces
  let levels = [-2, -1, 0, 1, 2]
  if (model === 'ellipsoid' || model === 'oneSheet' || model === 'twoSheets' || model === 'cylinder') {
    const sheets = model === 'twoSheets' ? [1, -1] : [1]
    for (const sign of sheets) {
      const vs: Range =
        model === 'ellipsoid' ? [-Math.PI / 2, Math.PI / 2] : model === 'twoSheets' ? [0, 1.5] : [-1.5, 1.5]
      const mesh = (resolution: number) => parametricSurface(
          (u, v) => {
            if (model === 'ellipsoid')
              return {
                x: a * Math.cos(v) * Math.cos(u),
                y: b * Math.cos(v) * Math.sin(u),
                z: c * Math.sin(v),
              }
            if (model === 'cylinder') return { x: a * Math.cos(u), y: a * Math.sin(u), z: v }
            const radius = a * (model === 'twoSheets' ? Math.sinh(v) : Math.cosh(v))
            return {
              x: radius * Math.cos(u),
              y: radius * Math.sin(u),
              z: sign * a * (model === 'twoSheets' ? Math.cosh(v) : Math.sinh(v)),
            }
          },
          [0, tau],
          vs,
          resolution,
          model,
        )
      surfaces.push(mesh(size))
      if (!options.gridSize) {
        if (contourSurfaces === surfaces) contourSurfaces = []
        contourSurfaces.push(mesh(81))
      }
    }
  } else {
    const f = (x: number, y: number) => {
      switch (model) {
        case 'paraboloid':
          return a * (x * x + y * y)
        case 'saddle':
          return a * (x * x - y * y)
        case 'cone':
          return a * Math.hypot(x, y)
        case 'limitXY':
          return (x * y) / (x * x + y * y)
        case 'limitParabolic':
          return (x * x * y) / (x ** 4 + y * y)
        case 'lagrange':
          return x * x + 2 * y * y
      }
    }
    const clustered = model === 'limitXY' || model === 'limitParabolic'
    const mesh = (n: number) => {
      if (!clustered || extent[0] >= 0 || extent[1] <= 0) return surfaceGrid(f, extent, extent, n, model)
      const coord = (t: number) => (t < 0 ? extent[0] : extent[1]) * t * t
      return parametricSurface((u, v) => {
        const x = coord(u), y = model === 'limitParabolic' ? coord(v) * Math.abs(v) : coord(v)
        return { x, y, z: f(x, y) }
      }, [-1, 1], [-1, 1], n, model)
    }
    surfaces.push(mesh(size))
    contourSurfaces = options.gridSize ? surfaces : [mesh(81)]
    if (model === 'limitXY' || model === 'limitParabolic') {
      levels = [-0.4, -0.2, 0, 0.2, 0.4]
      for (const m of [0, p.m])
        for (const side of [-1, 1])
          paths.push(
            linspace(0.001, 1, 151).map((t) => {
              const x = 2 * t * t * side,
                y = m * (model === 'limitXY' ? x : x * x)
              return { x, y, z: f(x, y) }
            }),
          )
    }
    if (model === 'lagrange') {
      paths.push(
        linspace(0, tau, 101).map((t) => {
          const x = a * Math.cos(t),
            y = a * Math.sin(t)
          return { x, y, z: f(x, y) }
        }),
      )
      stationary.push(
        { x: a, y: 0, z: a * a },
        { x: -a, y: 0, z: a * a },
        { x: 0, y: a, z: 2 * a * a },
        { x: 0, y: -a, z: 2 * a * a },
      )
      levels = [a * a, 2 * a * a]
    }
  }
  return {
    kind: 'surface' as const,
    surfaces,
    paths,
    stationary,
    contours: levels.map((level) => ({ level, segments: contourSurfaces.flatMap((s) => contourGrid(s, level)) })),
  }
}
