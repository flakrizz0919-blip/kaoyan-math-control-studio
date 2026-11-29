import type { Distribution, Point, StateSpace, TransferFunction } from '../types'
import { dot, matrix, normInf } from './linearAlgebra'
import { cabs, polynomialRoots, polyTrim, polyMul } from './complex'
import { linspace } from './mathEval'

function validateTF(tf: TransferFunction) {
  if (
    !tf.den.length ||
    tf.den.every((v) => !v) ||
    ![...tf.num, ...tf.den].every(Number.isFinite) ||
    (tf.delay ?? 0) < 0
  )
    throw new RangeError('Invalid transfer function')
}
/** Polynomial long division; quotient terms correspond to delta and its derivatives. */
export function dividePolynomials(num: number[], den: number[]) {
  const r = polyTrim(num),
    d = polyTrim(den),
    n = r.length - d.length
  if (d.length === 1 && !d[0]) throw new RangeError('Zero denominator')
  if (n < 0) return { quotient: [0], remainder: r }
  const quotient: number[] = []
  for (let k = 0; k <= n; k++) {
    const v = r[k] / d[0]
    quotient.push(v)
    for (let i = 0; i < d.length; i++) r[i + k] -= v * d[i]
  }
  return { quotient: polyTrim(quotient), remainder: polyTrim(r.slice(n + 1)) }
}
export function canonicalRealization(tf: TransferFunction): StateSpace {
  validateTF(tf)
  const den = polyTrim(tf.den),
    num = polyTrim(tf.num)
  if (num.length > den.length || tf.delay) throw new RangeError('A proper rational transfer is required')
  const n = den.length - 1,
    d = den.map((v) => v / den[0]),
    p = [...Array(den.length - num.length).fill(0), ...num].map((v) => v / den[0])
  return {
    A: matrix(n, n, (i, j) => (i === n - 1 ? -d[n - j] : Number(j === i + 1))),
    B: Array.from({ length: n }, (_, i) => Number(i === n - 1)),
    C: d
      .slice(1)
      .map((v, i) => p[i + 1] - p[0] * v)
      .reverse(),
    D: p[0],
  }
}
function integrationStep(A: StateSpace['A']) {
  let rate = normInf(A)
  if (A.length === 2) {
    const [[a, b], [c, d]] = A
    const halfTrace = (a + d) / 2
    const disc = ((a - d) / 2) ** 2 + b * c
    rate = disc < 0 ? Math.hypot(halfTrace, Math.sqrt(-disc)) : Math.abs(halfTrace) + Math.sqrt(disc)
  }
  return Math.min(0.025, 0.12 / Math.max(1, rate))
}
type Input = 'step' | 'impulse' | ((t: number) => number)
export interface StateSample {
  t: number
  state: number[]
  output: number
}
/** Impulse jumps x(0+) by B. D·delta(t) is returned separately from ordinary samples. */
export function simulateLti(
  sys: StateSpace,
  options: { end?: number; samples?: number; initial?: number[]; input?: Input; maxStep?: number } = {},
) {
  const { A, B, C, D } = sys,
    input = options.input ?? 'step',
    end = options.end ?? 8
  if (end <= 0 || (options.maxStep !== undefined && options.maxStep <= 0))
    throw new RangeError('Positive time interval required')
  let x = options.initial ? [...options.initial] : B.map(() => 0)
  if (
    A.length !== x.length ||
    B.length !== x.length ||
    C.length !== x.length ||
    A.some((r) => r.length !== x.length)
  )
    throw new RangeError('State dimension mismatch')
  if (input === 'impulse') x = x.map((v, i) => v + B[i])
  const u = typeof input === 'function' ? input : () => Number(input === 'step')
  const k1 = new Array<number>(x.length), k2 = new Array<number>(x.length)
  const k3 = new Array<number>(x.length), k4 = new Array<number>(x.length)
  const stage = new Array<number>(x.length)
  function derivative(at: number, state: number[], out: number[]) {
    const value = u(at)
    for (let i = 0; i < A.length; i++) {
      let v = B[i] * value
      for (let j = 0; j < state.length; j++) v += A[i][j] * state[j]
      out[i] = v
    }
  }
  function advanceStage(slope: number[], h: number) {
    for (let i = 0; i < x.length; i++) stage[i] = x[i] + h * slope[i]
  }
  const times = linspace(0, end, options.samples ?? 401),
    samples: StateSample[] = []
  const maxStep = options.maxStep ?? integrationStep(A)
  for (let i = 0; i < times.length; i++) {
    const t = times[i]
    samples.push({ t, state: [...x], output: dot(C, x) + D * u(t) })
    if (i === times.length - 1) break
    const dt = times[i + 1] - t,
      steps = Math.max(1, Math.ceil(dt / maxStep)),
      h = dt / steps
    for (let j = 0; j < steps; j++) {
      const now = t + j * h
      derivative(now, x, k1)
      advanceStage(k1, h / 2)
      derivative(now + h / 2, stage, k2)
      advanceStage(k2, h / 2)
      derivative(now + h / 2, stage, k3)
      advanceStage(k3, h)
      derivative(now + h, stage, k4)
      for (let k = 0; k < x.length; k++) x[k] += h * (k1[k] + 2 * k2[k] + 2 * k3[k] + k4[k]) / 6
    }
  }
  const distributions: Distribution[] = input === 'impulse' && D ? [{ time: 0, weight: D, order: 0 }] : []
  return { samples, distributions }
}
export function timeResponse(tf: TransferFunction, input: 'step' | 'impulse', end = 8, samples = 401) {
  validateTF(tf)
  const den = input === 'step' ? polyMul(tf.den, [1, 0]) : tf.den
  const { quotient, remainder } = dividePolynomials(tf.num, den),
    delay = tf.delay ?? 0
  const distributions: Distribution[] = quotient.flatMap((weight, i) =>
    weight ? [{ time: delay, order: quotient.length - 1 - i, weight }] : [],
  )
  const sys = canonicalRealization({ num: remainder, den })
  const speed = Math.max(1, ...polynomialRoots(den).map(cabs))
  const before: Point[] =
    delay > 0
      ? [
          { x: 0, y: 0 },
          { x: Math.min(end, delay), y: 0 },
        ]
      : []
  const after: Point[] =
    delay < end
      ? simulateLti(sys, { input: 'impulse', end: end - delay, samples, maxStep: Math.min(0.025, 0.12 / speed) }).samples.map(
          (s) => ({ x: s.t + delay, y: s.output }),
        )
      : delay === end
        ? [{ x: end, y: dot(sys.C, sys.B) }]
        : []
  return { segments: [before, after].filter((s) => s.length), distributions }
}
const bisect = (f: (x: number) => number, a: number, b: number) => {
  const sign = Math.sign(f(a))
  for (let i = 0; i < 58; i++) {
    const m = (a + b) / 2
    if (Math.sign(f(m)) === sign) a = m
    else b = m
  }
  return (a + b) / 2
}
/** Normalized unit step error 1-y(t), using dimensionless time tau=omega_n*t. */
function normalizedError(z: number, t: number) {
  if (z === 1) return (1 + t) * Math.exp(-t)
  if (z < 1) {
    const d = Math.sqrt(1 - z * z)
    return Math.exp(-z * t) * (Math.cos(d * t) + (z * Math.sin(d * t)) / d)
  }
  const d = Math.sqrt(z * z - 1),
    slow = 1 / (z + d),
    fast = z + d
  return (fast * Math.exp(-slow * t) - slow * Math.exp(-fast * t)) / (fast - slow)
}
export function secondOrderMetrics(zeta: number, wn: number) {
  if (wn <= 0 || !Number.isFinite(wn + zeta)) throw new RangeError('Invalid natural frequency or damping')
  const poles = polynomialRoots([1, 2 * zeta * wn, wn * wn])
  if (zeta <= 0)
    return {
      stability: zeta === 0 ? 'marginal' : 'unstable',
      poles,
      overshootPercent: null,
      peakTime: null,
      riseTime: null,
      rise10to90: null,
      settling2: null,
      settling5: null,
    }
  const d = zeta < 1 ? Math.sqrt(1 - zeta * zeta) : 0,
    peak = d ? Math.PI / d : 0
  const error = (t: number) => normalizedError(zeta, t)
  function firstError(value: number) {
    let upper = peak || 1
    while (error(upper) > value) upper *= 2
    return bisect((t) => error(t) - value, 0, upper) / wn
  }
  function settling(band: number) {
    if (!d) return firstError(band)
    // Extrema at k*pi/d have magnitude exp(-zeta*k*pi/d).
    const k = Math.max(0, Math.ceil(-Math.log(band) / (zeta * peak)) - 1)
    const sign = (-1) ** k
    return bisect((t) => sign * error(t) - band, k * peak, (k + 1) * peak) / wn
  }
  return {
    stability: 'stable',
    poles,
    overshootPercent: d ? 100 * Math.exp(-zeta * peak) : 0,
    peakTime: d ? peak / wn : null,
    riseTime: d ? (Math.PI - Math.acos(zeta)) / (wn * d) : null,
    rise10to90: firstError(0.1) - firstError(0.9),
    settling2: settling(0.02),
    settling5: settling(0.05),
  }
}
