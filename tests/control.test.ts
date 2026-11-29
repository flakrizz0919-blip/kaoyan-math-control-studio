import { expect, it } from 'vitest'
import {
  bode,
  cabs,
  describingFunction,
  frequencyResponse,
  nyquistCriterion,
  nyquistCurve,
  polyEval,
  polynomialRoots,
  rootLocus,
  routhTable,
  secondOrderMetrics,
  simulateLti,
  stabilityMargins,
  timeResponse,
} from '../src/engine'
import { catalogById } from '../src/data'
import { evaluateItem } from '../src/engine'

it('solves complex and higher-order characteristic polynomials including repeated and origin roots', () => {
  for (const p of [
    [1, 0, 1],
    [1, 6, 11, 6],
    [1, 4, 6, 4, 1],
    [1, 0, 0, 0, 0],
    [1, 0, 0, 0, 1],
  ]) {
    const roots = polynomialRoots(p)
    expect(roots).toHaveLength(p.length - 1)
    for (const z of roots) expect(cabs(polyEval(p, z))).toBeLessThan(1e-8)
  }
})
it('matches canonical second-order timings and handles every damping regime', () => {
  const m = secondOrderMetrics(0.5, 2)
  expect(m.overshootPercent).toBeCloseTo(16.30335, 4)
  expect(m.peakTime).toBeCloseTo(Math.PI / Math.sqrt(3), 10)
  expect(m.riseTime).toBeCloseTo((2 * Math.PI) / (3 * Math.sqrt(3)), 10)
  expect(m.settling2).toBeCloseTo(4.038, 2)
  expect(m.settling5).toBeCloseTo(2.645, 2)
  expect(secondOrderMetrics(1, 2).overshootPercent).toBe(0)
  expect(secondOrderMetrics(2, 2).rise10to90).toBeGreaterThan(0)
  expect(secondOrderMetrics(0, 2).settling2).toBeNull()
  expect(secondOrderMetrics(-0.2, 2).stability).toBe('unstable')
})
it('evaluates Bode corners, continuous delay phase and signed stability margins', () => {
  const [, corner] = bode({ num: [1], den: [1, 1] }, 0.1, 10, 3)
  expect(corner.magnitudeDb).toBeCloseTo(-3.0102999566, 8)
  expect(corner.phaseDeg).toBeCloseTo(-45, 10)
  const phase = bode({ num: [1], den: [1], delay: 2 }, 0.1, 100, 11)
  expect(phase.at(-1)!.phaseDeg).toBeCloseTo((-200 * 180) / Math.PI, 6)
  expect(cabs(frequencyResponse({ num: [1], den: [1], delay: 2 }, 100))).toBeCloseTo(1)
  const stable = stabilityMargins({ num: [1], den: [1, 3, 2, 0] })
  expect(stable.phaseCrossover).toBeCloseTo(Math.SQRT2, 8)
  expect(stable.gainMargin).toBeCloseTo(6, 8)
  expect(stable.phaseMarginDeg).toBeGreaterThan(0)
  expect(stabilityMargins({ num: [6], den: [1, 3, 2, 0] }).phaseMarginDeg).toBeCloseTo(0, 7)
  expect(stabilityMargins({ num: [8], den: [1, 3, 2, 0] }).gainMarginDb).toBeLessThan(0)
})
it('counts Nyquist winding with an indented imaginary-axis pole', () => {
  const stable = nyquistCriterion({ num: [1], den: [1, 3, 2, 0] })
  expect(stable.indentations).toHaveLength(1)
  expect(stable.Z).toBe(0)
  const unstable = nyquistCriterion({ num: [8], den: [1, 3, 2, 0] })
  expect(unstable.winding).toBe(-2)
  expect(unstable.Z).toBe(2)
  expect(nyquistCriterion({ num: [6], den: [1, 3, 2, 0] }).critical).toBe(true)
  const openUnstable = nyquistCriterion({ num: [2], den: [1, -1] })
  expect(openUnstable.P).toBe(1)
  expect(openUnstable.winding).toBe(1)
  expect(openUnstable.Z).toBe(0)
})
it('preserves branch equations, breakaway gains, imaginary crossings and positive-feedback angles', () => {
  const a = rootLocus({ num: [1], den: [1, 2, 0] }, 20, 41)
  expect(a.centroid).toBe(-1)
  expect(a.asymptoteAngles).toEqual([90, 270])
  expect(a.breakaways).toContainEqual({ x: -1, gain: 1 })
  for (const branch of a.branches)
    branch.forEach((z, i) => expect(cabs(polyEval([1, 2, a.gains[i]], z))).toBeLessThan(1e-8))
  const tri = rootLocus({ num: [1], den: [1, 6, 8, 0] }, 60, 41)
  expect(tri.crossings.find((c) => c.omega > 0)?.gain).toBeCloseTo(48, 9)
  expect(tri.crossings.find((c) => c.omega > 0)?.omega).toBeCloseTo(Math.sqrt(8), 9)
  expect(rootLocus({ num: [1], den: [1, 2, 0] }, 10, 11, -1).asymptoteAngles).toEqual([0, 180])
})
it('represents improper links and delays with distributions and causal segments', () => {
  expect(timeResponse({ num: [2, 0], den: [1] }, 'step').distributions).toEqual([
    { time: 0, order: 0, weight: 2 },
  ])
  expect(timeResponse({ num: [2, 3, 1], den: [1] }, 'impulse').distributions).toEqual([
    { time: 0, order: 2, weight: 2 },
    { time: 0, order: 1, weight: 3 },
    { time: 0, order: 0, weight: 1 },
  ])
  expect(timeResponse({ num: [1], den: [1], delay: 1.5 }, 'impulse').distributions[0].time).toBe(1.5)
  const delay = timeResponse({ num: [1], den: [1], delay: 1.5 }, 'step', 4, 21)
  expect(delay.segments[0].at(-1)).toEqual({ x: 1.5, y: 0 })
  expect(delay.segments[1][0]).toEqual({ x: 1.5, y: 1 })
  const allpass = timeResponse({ num: [-1, 1], den: [1, 1] }, 'step', 8, 41)
  expect(allpass.segments[0][0].y).toBe(-1)
  expect(allpass.segments[0].at(-1)!.y).toBeCloseTo(1, 2)
})
it('integrates arbitrary initial conditions and input using RK4', () => {
  const sys = { A: [[-1]], B: [1], C: [2], D: 0.5 }
  const step = simulateLti(sys, { initial: [2], input: 'step', end: 1, samples: 11 })
  expect(step.samples.at(-1)!.output).toBeCloseTo(2.5 + 2 / Math.E, 8)
  const impulse = simulateLti(sys, { input: 'impulse', end: 1 })
  expect(impulse.samples[0].state).toEqual([1])
  expect(impulse.distributions).toEqual([{ time: 0, weight: 0.5, order: 0 }])
  const ramp = simulateLti({ A: [[0]], B: [1], C: [1], D: 0 }, { input: (t) => t, end: 2 })
  expect(ramp.samples.at(-1)!.output).toBeCloseTo(2, 10)
})
it('compares compensated open loops and closed steps, and reports PID steady error', () => {
  const lead = evaluateItem(catalogById.get('lead-comp')!)
  if (lead.kind !== 'control') throw Error()
  expect(lead.comparison?.tf.den).toEqual([1, 2, 0])
  expect(lead.closedStep!.segments).not.toEqual(lead.baselineClosedStep!.segments)
  const pid = evaluateItem(catalogById.get('pid')!)
  expect(pid.kind === 'control' && pid.pid?.steadyError).toBe(0)
  expect(routhTable([1, 3, 2, 8]).rightHalfPlane).toBe(2)
  expect(routhTable([1, 3, 2, 6]).auxiliaryRows).toEqual([2])
})
it('recovers relay and saturation harmonics and a negative hysteresis quadrature', () => {
  expect(describingFunction('relay', 2, 1, 3).value.re).toBeCloseTo(6 / Math.PI, 4)
  expect(describingFunction('saturation', 0.5, 1, 2).value.re).toBeCloseTo(2, 10)
  expect(describingFunction('deadZone', 0.5, 1).value.re).toBe(0)
  const hysteresis = describingFunction('hysteresis', 2, 1, 1, 8192).value
  expect(hysteresis.im).toBeCloseTo(-1 / Math.PI, 3)
  expect(hysteresis.re).toBeCloseTo(Math.sqrt(3) / Math.PI, 3)
  expect(describingFunction('backlash', 2, 0.5).value.im).toBeLessThan(0)
})
it('distinguishes finite, unbounded and unstable tracking errors across types 0–2', () => {
  const item = catalogById.get('steady-error')!
  for (const type of [0, 1, 2]) {
    const result = evaluateItem(item, { type, K: 2, Tz: 2 })
    if (result.kind !== 'control' || !result.steadyErrors) throw Error()
    expect(result.steadyErrors.stable).toBe(true)
    expect(result.steadyErrors.errors[type].value).toBeCloseTo(type === 0 ? 1 / 3 : 1 / 2, 10)
    expect(result.steadyErrors.errors[type].constant.value).toBe(2)
    if (type < 2) expect(result.steadyErrors.errors[type + 1].status).toBe('unbounded')
  }
  const unstable = evaluateItem(item, { type: 2, Tz: 0 })
  expect(unstable.kind === 'control' && unstable.steadyErrors?.errors[0].status).toBe('unstable')
})

it('resolves the analytical resonance crest and its reciprocal notch on the default grid', () => {
  const wn = 3.217
  const zeta = 0.05
  const numerator = [wn ** 2]
  const denominator = [1, 2 * zeta * wn, wn ** 2]
  const peak = -20 * Math.log10(2 * zeta * Math.sqrt(1 - zeta ** 2))
  for (const notch of [false, true]) {
    const tf = notch ? { num: denominator, den: numerator } : { num: numerator, den: denominator }
    const points = bode(tf)
    expect(points.length).toBeGreaterThan(601)
    expect(points.filter(p => Math.abs(p.omega / wn - 1) < 0.05).length).toBeGreaterThan(12)
    const measured = Math.max(...points.map(p => (notch ? -1 : 1) * p.magnitudeDb!))
    expect(Math.abs(measured - peak)).toBeLessThan(0.15)
  }
})

it('samples the critical root-locus gains and their neighborhoods on the default grid', () => {
  const locus = rootLocus({ num: [1], den: [1, 6, 8, 0] }, 60)
  expect(locus.gains.length).toBeGreaterThanOrEqual(361)
  for (const { gain } of [...locus.crossings, ...locus.breakaways]) {
    if (gain <= 0 || gain >= 60) continue
    const i = locus.gains.indexOf(gain)
    expect(i).toBeGreaterThan(0)
    expect(gain - locus.gains[i - 1]).toBeLessThan(0.005)
    expect(locus.gains[i + 1] - gain).toBeLessThan(0.005)
  }
  expect(timeResponse({ num: [1], den: [1, 1] }, 'step').segments[0]).toHaveLength(401)
})

it('splits both Nyquist branches at an imaginary-axis pole between grid points', () => {
  const curve = nyquistCurve({ num: [1], den: [1, 0, 9] }, 0.1, 100, 41)
  expect(curve.positiveSegments).toHaveLength(2)
  expect(curve.negativeSegments).toHaveLength(2)
  expect(curve.positiveSegments[0].at(-1)!.omega).toBeLessThan(3)
  expect(curve.positiveSegments[1][0].omega).toBeGreaterThan(3)
})
