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
function repeatedBreaks(range: Range, offset: number, period: number) {
  const start = Math.ceil((range[0] - offset) / period),
    end = Math.floor((range[1] - offset) / period)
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
): CurveView {
  const { a = 1, k = 1, h = 0, C = 1, v = 0 } = p
  const curves: Series[] = []
  const add = (name: string, f: (x: number) => number, breaks: number[] = []) =>
    curves.push({ label: name, segments: sampleCartesian(f, range, count, breaks) })
  const points = (name: string, pts: Point[]) =>
    curves.push({ label: name, style: 'points', segments: [pts] })
  const result: CurveView = { kind: 'curves', series: curves }
  if (model in taylorFunctions) {
    const coef = taylorCoefficients(model, p.n, p.center, p.alpha)
    add(label, (x) => taylorFunctions[model](x, p.alpha))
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
    expInv: (x) => (Math.abs(x) < 1e-6 ? NaN : Math.exp(a / x)),
    logisticJump: (x) => (Math.abs(x) < 1e-6 ? NaN : 1 / (1 + Math.exp(a / x))),
    flatBump: (x) => (Math.abs(x) < 1e-6 ? 0 : Math.exp(-a / (x * x))),
    witchRational: (x) => (a * x) / (1 + x * x),
  }
  if (basic[model]) {
    let breaks: number[] = []
    if (model === 'floor' || model === 'fraction') breaks = repeatedBreaks(range, h, 1)
    if (model === 'tan' || model === 'sec') breaks = repeatedBreaks(range, Math.PI / (2 * k), Math.PI / k)
    if (model === 'cot' || model === 'csc') breaks = repeatedBreaks(range, 0, Math.PI / k)
    if (model === 'expInv' || model === 'logisticJump') breaks = [0]
    if (model === 'sign') {
      breaks = [h]
      points('跳点取值', [{ x: h, y: 0 }])
    }
    if ((model === 'power' && p.alpha <= 0) || (model === 'rationalPower' && p.num <= 0)) breaks = [0]
    if (model === 'log' && p.base === 1) result.note = '底数必须为正且不等于 1。'
    else add(label, basic[model], breaks)
    return result
  }
  switch (model) {
    case 'oscillation':
      add(label, (x) => (x === 0 ? 0 : x ** p.p * Math.sin(1 / x)), [0])
      add('上包络', (x) => Math.abs(x) ** p.p)
      add('下包络', (x) => -(Math.abs(x) ** p.p))
      break
    case 'dirichlet':
    case 'thomae': {
      const rats: Point[] = [],
        gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x)
      for (let q = 1; q <= p.q; q++)
        for (let m = Math.ceil(range[0] * q); m <= range[1] * q; m++)
          if (gcd(Math.abs(m), q) === 1) rats.push({ x: m / q, y: model === 'dirichlet' ? 1 : 1 / q })
      points('既约有理数样点', rats)
      points(
        '无理数样点',
        linspace(range[0], range[1], count)
          .slice(0, -1)
          .map((x) => ({ x: x + (Math.SQRT2 * (range[1] - range[0])) / (2 * count), y: 0 })),
      )
      result.note = '有限样点示意。最大分母限制有理样点的密度。'
      break
    }
    case 'gaussianIntegral':
    case 'sincIntegral': {
      const f =
        model === 'gaussianIntegral' ? (x: number) => Math.exp(-a * x * x) : (x: number) => sinc(a * x)
      add('变上限积分', (x) => integrate(f, 0, x))
      add('被积函数', f)
      break
    }
    case 'limitSinc':
      add(label, (x) => (x === 0 ? NaN : sinc(x)), [0])
      add('极限', () => 1)
      break
    case 'limitEuler':
      add(label, (x) => Math.exp(x * Math.log1p(1 / x)))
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
        const osc = p.zeta < 1 ? Math.cos : Math.cosh,
          odd = p.zeta < 1 ? Math.sin : Math.sinh
        return Math.exp(-b * x) * (C * osc(d * x) + ((v + b * C) * odd(d * x)) / d)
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
        (x) => direction * (p.p === 1 ? Math.log(x) : Math.expm1((1 - p.p) * Math.log(x)) / (1 - p.p)),
      )
      result.values = { convergence: (p.p - 1) * direction > 0 ? '收敛' : '发散' }
      break
    }
    case 'hook': {
      add(label, (x) => (Math.abs(x) < 1e-6 ? NaN : x + a / x), [0])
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
): CurveView {
  const { a } = p
  let segments: Point[][]
  switch (model) {
    case 'cycloid':
      segments = sampleParametric(
        (t) => ({ x: a * (t - Math.sin(t)), y: a * (1 - Math.cos(t)) }),
        range,
        count,
      )
      break
    case 'astroid':
      segments = sampleParametric((t) => ({ x: a * Math.cos(t) ** 3, y: a * Math.sin(t) ** 3 }), range, count)
      break
    case 'folium':
      segments = sampleParametric(
        (t) => ({ x: safeDiv(3 * a * t, 1 + t ** 3), y: safeDiv(3 * a * t * t, 1 + t ** 3) }),
        range,
        count,
        [-1],
      )
      break
    case 'tractrix':
      segments = sampleParametric((t) => ({ x: a * (t - Math.tanh(t)), y: a / Math.cosh(t) }), range, count)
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
      segments = samplePolar(r, range, count, breaks)
    }
  }
  return { kind: 'curves', series: [{ label, segments }] }
}

export function surfaceLab(model: ModelsByKind['surface3d'], p: Parameters, options: EvaluationOptions = {}) {
  const { a = 1, b = 1, c = 1 } = p,
    size = options.gridSize ?? 35,
    extent = options.domain ?? [-3, 3]
  const surfaces: Surface[] = [],
    paths: Point3[][] = [],
    stationary: Point3[] = []
  let levels = [-2, -1, 0, 1, 2]
  if (model === 'ellipsoid' || model === 'oneSheet' || model === 'twoSheets' || model === 'cylinder') {
    const sheets = model === 'twoSheets' ? [1, -1] : [1]
    for (const sign of sheets) {
      const vs: Range =
        model === 'ellipsoid' ? [-Math.PI / 2, Math.PI / 2] : model === 'twoSheets' ? [0, 1.5] : [-1.5, 1.5]
      surfaces.push(
        parametricSurface(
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
          size,
          model,
        ),
      )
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
    surfaces.push(surfaceGrid(f, extent, extent, size, model))
    if (model === 'limitXY' || model === 'limitParabolic') {
      for (const m of [0, p.m])
        for (const side of [-1, 1])
          paths.push(
            linspace(0.001, 2, 51).map((t) => {
              const x = t * side,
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
    contours: levels.map((level) => ({ level, segments: surfaces.flatMap((s) => contourGrid(s, level)) })),
  }
}
