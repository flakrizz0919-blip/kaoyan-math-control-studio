import type {
  EvaluationOptions,
  LinkModel,
  NonlinearModel,
  Parameters,
  RootModel,
  Series,
  TransferFunction,
} from '../types'
import { bode, nyquistCriterion, nyquistCurve, stabilityMargins } from './frequency'
import { polynomialRoots, polyAdd, polyMul, polyTrim } from './complex'
import { rootLocus } from './rootLocus'
import { secondOrderMetrics, timeResponse } from './timeResponse'
import { linspace } from './mathEval'
import { describingFunction } from './nonlinear'

export const seriesTF = (a: TransferFunction, b: TransferFunction): TransferFunction => ({
  num: polyMul(a.num, b.num),
  den: polyMul(a.den, b.den),
  delay: (a.delay ?? 0) + (b.delay ?? 0),
})
export function unityFeedback(tf: TransferFunction): TransferFunction {
  if (tf.delay) throw new RangeError('A delayed feedback loop is not a rational transfer function')
  return { num: tf.num, den: polyAdd(tf.den, tf.num) }
}
const lagPlant: TransferFunction = { num: [1], den: [1, 2, 0] }
/** Routh array, including zero pivot and all-zero-row (auxiliary polynomial) cases. */
export function routhTable(coeff: number[]) {
  const p = polyTrim(coeff),
    n = p.length - 1,
    cols = Math.ceil((n + 1) / 2)
  if (n === 0) return { rows: [p], auxiliaryRows: [], rightHalfPlane: 0 }
  const rows = [
    Array.from({ length: cols }, (_, j) => p[2 * j] ?? 0),
    Array.from({ length: cols }, (_, j) => p[2 * j + 1] ?? 0),
  ]
  const auxiliaryRows: number[] = []
  for (let i = 1; i <= n; i++) {
    const current = rows[i],
      previous = rows[i - 1]
    if (current.every((v) => Math.abs(v) < 1e-12)) {
      auxiliaryRows.push(i)
      for (let j = 0; j < cols; j++) current[j] = previous[j] * (n - i + 1 - 2 * j)
    }
    if (i === n) break
    if (Math.abs(current[0]) < 1e-12) current[0] = 1e-10
    rows.push(
      Array.from(
        { length: cols },
        (_, j) => (previous[j + 1] ?? 0) - (previous[0] * (current[j + 1] ?? 0)) / current[0],
      ),
    )
  }
  const first = rows.map((r) => r[0])
  return { rows, auxiliaryRows, rightHalfPlane: first.filter((x, i) => i > 0 && x * first[i - 1] < 0).length }
}
/** Time, frequency and pole-zero data for the same (possibly delayed or improper) transfer function. */
export function transferViews(tf: TransferFunction, end = 8, n = 401) {
  return {
    tf,
    step: timeResponse(tf, 'step', end, n),
    impulse: timeResponse(tf, 'impulse', end, n),
    bode: bode(tf, 0.01, 100, Math.max(601, n)),
    nyquist: nyquistCurve(tf, 0.01, 100, Math.max(601, n)),
    poles: polynomialRoots(tf.den),
    zeros: polynomialRoots(tf.num),
  }
}
export function classicalLab(model: LinkModel, p: Parameters, n = 401) {
  if (model === 'signals') {
    const times = linspace(0, 6, n),
      fs = [
        () => p.A,
        (t: number) => p.A * t,
        (t: number) => (p.A * t * t) / 2,
        (t: number) => p.A * Math.sin(p.omega * t),
      ]
    const series: Series[] = fs.map((f, i) => ({
      label: ['阶跃', '斜坡', '抛物线', '正弦'][i],
      segments: [times.map((x) => ({ x, y: f(x) }))],
    }))
    return { kind: 'signals' as const, series, impulses: [{ time: 0, weight: p.A, order: 0 }] }
  }
  const { K = 1, T = 1, wn = 2, zeta = 0.5 } = p
  const base = { num: [wn * wn], den: [1, 2 * zeta * wn, wn * wn] }
  let tf: TransferFunction, baseline: TransferFunction | undefined
  let controller: TransferFunction | undefined
  let responseTF: TransferFunction | undefined, baselineResponse: TransferFunction | undefined
  switch (model) {
    case 'gain':
      tf = { num: [K], den: [1] }
      break
    case 'integrator':
      tf = { num: [K], den: [1, 0] }
      break
    case 'differentiator':
      tf = { num: [p.kd, 0], den: [1] }
      break
    case 'firstOrder':
    case 'lag1':
      tf = { num: [K], den: [T, 1] }
      break
    case 'lead1':
      tf = { num: [T, 1], den: [1] }
      break
    case 'secondOrder':
    case 'oscillator':
      tf = { ...base, num: [K * wn * wn] }
      break
    case 'lead2':
      tf = { num: [1 / (wn * wn), (2 * zeta) / wn, 1], den: [1] }
      break
    case 'delay':
      tf = { num: [1], den: [1], delay: p.tau }
      break
    case 'allpass':
      tf = { num: [-T, 1], den: [T, 1] }
      break
    case 'addedZero':
    case 'addedRhpZero':
      baseline = base
      tf = seriesTF(base, { num: [(model === 'addedZero' ? 1 : -1) / p.location, 1], den: [1] })
      break
    case 'addedPole':
      baseline = base
      tf = seriesTF(base, { num: [1], den: [1 / p.location, 1] })
      break
    case 'margins':
      tf = { num: [K], den: [0.5, 1.5, 1, 0] }
      break
    case 'nyquist':
    case 'routh':
      tf = { num: [K], den: [1, 3, 2, 0] }
      break
    case 'lead':
    case 'lag':
    case 'leadLag': {
      const lead = { num: [p.alpha * T, 1], den: [T, 1] },
        lagTime = model === 'leadLag' ? p.T2 : T
      const lag = { num: [p.beta * lagTime, 1], den: [lagTime, 1] }
      controller = model === 'lead' ? lead : model === 'lag' ? lag : seriesTF(lead, lag)
      baseline = lagPlant
      tf = seriesTF(lagPlant, controller)
      responseTF = unityFeedback(tf)
      baselineResponse = unityFeedback(lagPlant)
      break
    }
    case 'pid': {
      const plant = { num: [1], den: [1, 2, 1] }
      controller = p.ki
        ? { num: polyTrim([p.kd, p.kp, p.ki]), den: [1, 0] }
        : { num: polyTrim([p.kd, p.kp]), den: [1] }
      tf = unityFeedback(seriesTF(plant, controller))
      baseline = unityFeedback(plant)
      break
    }
    case 'steadyError':
      tf = { num: polyTrim([K * p.Tz, K]), den: [1, 1, ...Array(p.type).fill(0)] }
      responseTF = unityFeedback(tf)
      break
  }
  const end = Math.max(6, 6 * T, 8 / wn)
  const views = transferViews(tf, end, n)
  const stable = views.poles.every((z) => z.re < -1e-8)
  const finalValue = model === 'pid' && stable ? tf.num.at(-1)! / tf.den.at(-1)! : null
  const firstOrder =
    model === 'firstOrder'
      ? {
          rise10to90: T * Math.log(9),
          settling2: -T * Math.log(0.02),
          settling5: -T * Math.log(0.05),
          overshootPercent: 0,
          peakTime: null,
        }
      : null
  const secondOrder = model === 'secondOrder' || model === 'oscillator' ? secondOrderMetrics(zeta, wn) : null
  const dampingSweep = secondOrder
    ? linspace(-0.3, 2.5, n).map((z) => ({ zeta: z, poles: polynomialRoots([1, 2 * z * wn, wn * wn]) }))
    : null
  const pid =
    finalValue === null
      ? null
      : {
          steadyError: 1 - finalValue,
          finalValue,
          overshootPercent:
            finalValue > 0
              ? Math.max(
                  0,
                  ((Math.max(...views.step.segments.flat().map((v) => v.y)) - finalValue) / finalValue) * 100,
                )
              : null,
        }
  const errStable = model === 'steadyError' && polynomialRoots(responseTF!.den).every((z) => z.re < -1e-8)
  const steadyErrors =
    model === 'steadyError'
      ? {
          stable: errStable,
          errors: ['阶跃', '斜坡', '抛物线'].map((input, i) => ({
            input,
            constant: { infinite: i < p.type, value: i < p.type ? null : i === p.type ? K : 0 },
            status: !errStable ? 'unstable' : i > p.type ? 'unbounded' : 'finite',
            value: !errStable || i > p.type ? null : i < p.type ? 0 : i === 0 ? 1 / (1 + K) : 1 / K,
          })),
        }
      : null
  return {
    kind: 'control' as const,
    ...views,
    model,
    controller,
    comparison: baseline ? transferViews(baseline, end, n) : null,
    closedStep: responseTF ? timeResponse(responseTF, 'step', end, n) : null,
    baselineClosedStep: baselineResponse ? timeResponse(baselineResponse, 'step', end, n) : null,
    firstOrder,
    secondOrder,
    dampingSweep,
    pid,
    steadyErrors,
    margins: model === 'margins' ? stabilityMargins(tf) : null,
    criterion: model === 'nyquist' ? nyquistCriterion(tf) : null,
    routh: model === 'routh' ? routhTable(unityFeedback(tf).den) : null,
  }
}
// Moving the gain marker leaves every sampled branch unchanged.
let lastLocus: { model: RootModel; count: number; result: ReturnType<typeof rootLocus> } | undefined
export function locusLab(model: RootModel, p: Parameters, n: number) {
  const three = model === 'threePoles' || model === 'threeOne'
  const tf: TransferFunction = {
    num: model === 'twoOne' ? [1, 3] : model === 'threeOne' ? [1, 1] : [1],
    den: three ? [1, 6, 8, 0] : [1, 2, 0],
  }
  const sign = model === 'positive' ? -1 : 1
  if (lastLocus?.model !== model || lastLocus.count !== n) {
    lastLocus = { model, count: n, result: rootLocus(tf, 60, n, sign) }
  }
  return {
    kind: 'rootLocus' as const,
    tf,
    gain: p.K,
    currentPoles: polynomialRoots(polyAdd(tf.den, tf.num, sign * p.K)),
    ...lastLocus.result,
  }
}
export function nonlinearLab(model: NonlinearModel, p: Parameters, options: EvaluationOptions) {
  const amplitudeCurve = linspace(0.1, Math.max(5, p.A), options.samples ?? 101).map((amplitude) => ({
    amplitude,
    ...describingFunction(model, amplitude, p.h, p.k, 256).value,
  }))
  return { kind: 'nonlinearity' as const, model, amplitudeCurve, ...describingFunction(model, p.A, p.h, p.k) }
}
