import { describe, expect, it } from 'vitest'
import { parseImplicitExpression } from '../src/engine/expressionParser'
import { analyzePoint1D, evaluateDoubleIntegral, numericalDerivative1D, sampleImplicitSandbox,
  solveFirstOrderOde, solveSecondOrderOde, type DoubleIntegralOptions } from '../src/engine/sandboxEngine'

describe('sandbox double integrals', () => {
  const square: DoubleIntegralOptions = { mode: 'cartesian-x', outer: [0, 1], lower: () => 0,
    upper: () => 1, integrand: (x, y) => x * y }
  it('integrates xy on the unit square and reports the area and estimated error', () => {
    const result = evaluateDoubleIntegral(square)
    expect(Math.abs(result.value - 0.25)).toBeLessThan(1e-6)
    expect(result.area).toBeCloseTo(1, 12)
    expect(result.estimatedError).toBeLessThan(1e-8)
    expect(result.reliable).toBe(true)
  })
  it('maps Cartesian X-type and Y-type regions to the same bounded parabola and line', () => {
    const xDomain = evaluateDoubleIntegral({ ...square, lower: x => x * x, upper: x => x, integrand: (x, y) => x + y })
    const yDomain = evaluateDoubleIntegral({ ...square, mode: 'cartesian-y', lower: y => y, upper: Math.sqrt, integrand: (x, y) => x + y })
    for (const result of [xDomain, yDomain]) {
      expect(result.value).toBeCloseTo(3 / 20, 9)
      expect(result.area).toBeCloseTo(1 / 6, 9)
      const rows = result.surfaceView.surfaces[0].rows
      expect(rows).toHaveLength(51)
      expect(rows.every(row => row.length === 51)).toBe(true)
      expect(rows.flat().every(p => p && p.y >= p.x ** 2 - 1e-12 && p.y <= p.x + 1e-12)).toBe(true)
      expect(result.hatching.segments).toHaveLength(31)
    }
  })
  it('adds the polar Jacobian exactly once for either kind of integrand, only in the quadrature', () => {
    const disk: DoubleIntegralOptions = { ...square, mode: 'polar', outer: [0, 2 * Math.PI],
      integrand: (x, y) => Math.exp(-x * x - y * y) }
    for (const result of [evaluateDoubleIntegral(disk), evaluateDoubleIntegral({ ...disk, integrandKind: 'polar',
      integrand: r => Math.exp(-r * r) })]) {
      expect(result.value).toBeCloseTo(Math.PI * (1 - Math.exp(-1)), 9)
      expect(result.area).toBeCloseTo(Math.PI, 10)
      expect(result.surfaceView.surfaces[0].rows[0][0]).toEqual({ x: 0, y: 0, z: 1 })
      expect(result.boundarySeries).toHaveLength(2)
    }
    const sector = evaluateDoubleIntegral({ ...disk, outer: [0, Math.PI / 2], lower: () => 1, upper: () => 2,
      integrandKind: 'polar', integrand: (r, theta) => r * Math.sin(theta) })
    expect(sector.value).toBeCloseTo(7 / 3, 10)
    expect(sector.boundarySeries).toHaveLength(3)
  })
  it('follows the eccentric polar disk and handles degenerate radial endpoints', () => {
    const result = evaluateDoubleIntegral({ ...square, mode: 'polar', outer: [-Math.PI / 2, Math.PI / 2],
      upper: theta => 2 * Math.cos(theta), integrand: () => 1 })
    expect(result.area).toBeCloseTo(Math.PI, 9)
    expect(result.value).toBeCloseTo(result.area, 10)
    expect(result.surfaceView.surfaces[0].rows.flat().every(p => p && (p.x - 1) ** 2 + p.y ** 2 <= 1 + 1e-12)).toBe(true)
  })
  it('labels a repeated sweep of the polar disk and counts both turns in the iterated integral', () => {
    const disk = evaluateDoubleIntegral({ ...square, mode: 'polar', outer: [0, 4 * Math.PI], integrand: () => 1 })
    expect(disk.multipleTurns).toBe(true)
    expect(disk.area).toBeCloseTo(2 * Math.PI, 10)
    expect(disk.value).toBeCloseTo(disk.area, 10)
  })
  it('flags cancellation at an improper pole and rejects invalid regions or non-real interiors', () => {
    const pole = evaluateDoubleIntegral({ ...square, outer: [-1, 1], integrand: x => 1 / x })
    expect(pole.reliable).toBe(false)
    for (const options of [{ lower: () => 2 }, { mode: 'polar' as const, lower: () => -1 },
      { outer: [1, 0] as [number, number] }, { integrand: () => NaN }])
      expect(() => evaluateDoubleIntegral({ ...square, ...options })).toThrow()
  })
})

describe('sandbox ODE solver', () => {
  it('solves independent first-order initial conditions forward and backward and samples the visible slope field', () => {
    const result = solveFirstOrderOde((_, y) => y, [{ x: 0, y: 1 }, { x: 0, y: 2 }], [-2, 2], [-3, 4])
    expect(result.complete).toBe(true)
    expect(result.slopeField.segments).toHaveLength(25 * 17)
    for (const [p, q] of result.slopeField.segments)
      expect((q.y - p.y) / (q.x - p.x)).toBeCloseTo((p.y + q.y) / 2, 9)
    result.solutionSeries.forEach((line, i) => {
      const points = line.segments[0]
      expect([points[0].x, points.at(-1)!.x]).toEqual([-2, 2])
      expect(Math.max(...points.map(p => Math.abs(p.y - (i + 1) * Math.exp(p.x))))).toBeLessThan(1e-4)
      expect(result.samples[i].some(p => p.x === 0 && p.y === i + 1)).toBe(true)
    })
  })
  it('integrates the harmonic oscillator with consistent velocities, trajectories and initial marker', () => {
    const result = solveSecondOrderOde((_, y) => -y, { x: 0, y: 1, v: 0 }, [0, 2 * Math.PI])
    for (const [i, line] of result.timeSeries.entries())
      expect(Math.max(...line.segments[0].map(p => Math.abs(p.y - (i === 0 ? Math.cos(p.x) : -Math.sin(p.x)))))).toBeLessThan(1e-4)
    expect(result.phaseSeries[0].segments[0].every(p => Math.abs(Math.hypot(p.x, p.y) - 1) < 1e-5)).toBe(true)
    expect(result.initialMarker).toMatchObject({ x: 1, y: 0 })
    const backward = solveSecondOrderOde((_, y) => -y, { x: Math.PI, y: -1, v: 0 }, [0, 2 * Math.PI])
    expect(backward.timeSeries[0].segments[0][0].y).toBeCloseTo(1, 8)
  })
  it('terminates before the finite-time blow-up without sending non-finite points to the plot', () => {
    const result = solveFirstOrderOde((_, y) => y * y, [{ x: 0, y: 1 }], [-1, 2], [-2, 2])
    const points = result.solutionSeries[0].segments[0]
    expect(result.complete).toBe(false)
    expect(points.at(-1)!.x).toBeLessThan(1)
    expect(points.at(-1)!.x).toBeGreaterThan(0.99)
    expect(points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true)
    expect(points[0].y).toBeCloseTo(0.5, 7)
  })
  it('rejects empty, excessive or out-of-domain initial values', () => {
    for (const initial of [[], Array(6).fill({ x: 0, y: 0 }), [{ x: -2, y: 0 }]])
      expect(() => solveFirstOrderOde(() => 1, initial, [0, 1], [0, 1])).toThrow()
    expect(() => solveSecondOrderOde(() => Infinity, { x: 0, y: 1, v: 1 }, [-1, 1])).toThrow()
  })
})

describe('point analysis and implicit contours', () => {
  it('finds two derivatives, a tangent and matching one-sided limits', () => {
    const result = analyzePoint1D(x => x ** 3, 2)
    expect(result.firstDerivative).toBeCloseTo(12, 8)
    expect(result.secondDerivative).toBeCloseTo(12, 5)
    expect(result.leftLimit).toBeCloseTo(8, 5)
    expect(result.rightLimit).toBeCloseTo(8, 5)
    expect(result.limitKind).toBe('finite')
    expect(result.tangent.segments[0].map(p => p.y)).toEqual([-4, 20])
  })
  it('distinguishes removable holes, jumps, poles, corners and oscillation', () => {
    const hole = analyzePoint1D(x => Math.sin(x) / x, 0)
    expect(hole.value).toBeNaN()
    expect(hole.limitKind).toBe('finite')
    expect(hole.leftLimit).toBeCloseTo(1, 7)
    expect(analyzePoint1D(Math.sign, 0).limitKind).toBe('jump')
    expect(analyzePoint1D(x => Math.sin(1 / x), 0).limitKind).toBe('undetermined')
    const pole = analyzePoint1D(x => 1 / x, 0)
    expect([pole.leftLimit, pole.rightLimit, pole.limitKind]).toEqual([-Infinity, Infinity, 'divergent'])
    expect(numericalDerivative1D(Math.abs, 0, 1)).toBeNaN()
    expect(numericalDerivative1D(x => x * Math.abs(x), 0, 2)).toBeNaN()
    expect(analyzePoint1D(Math.abs, 0).tangent.segments).toHaveLength(0)
  })
  it('uses the resolved implicit zero contour across both axes', () => {
    const series = sampleImplicitSandbox((x, y) => x ** 2 + y ** 2 - 1, [-2, 2], [-2, 2])
    expect(series.segments.length).toBeGreaterThan(200)
    expect(series.segments.flat().every(p => Math.abs(Math.hypot(p.x, p.y) - 1) < 0.001)).toBe(true)
  })
  it('rejects sign-changing poles and jumps on edges while retaining nearby genuine roots', () => {
    for (const text of ['1/x=0', '1/(y-0.37)=0', 'x<0 ? -1 : 1']) {
      expect(sampleImplicitSandbox(parseImplicitExpression(text), [-2, 2], [-2, 2]).segments).toHaveLength(0)
    }
    const roots = sampleImplicitSandbox(parseImplicitExpression('(x-1)/(x+0.4)=0'), [-2, 2], [-2, 2]).segments
    expect(roots).toHaveLength(119)
    expect(roots.flat().every(p => Math.abs(p.x - 1) < 0.001)).toBe(true)
  })
  it('cross-checks aliased reciprocal oscillations and recognizes a shrinking envelope', () => {
    expect(analyzePoint1D(x => Math.sin(Math.PI / x), 0).limitKind).toBe('undetermined')
    const damped = analyzePoint1D(x => x * Math.sin(1 / x), 0)
    expect(damped.limitKind).toBe('finite')
    expect(damped.leftLimit).toBeCloseTo(0, 6)
    expect(damped.rightLimit).toBeCloseTo(0, 6)
  })
  it('rescales derivative probes near domain boundaries and refines rapidly varying symmetric data', () => {
    for (const x of [1e-14, 1e-40])
      expect(numericalDerivative1D(Math.log, x, 1) * x).toBeCloseTo(1, 6)
    expect(numericalDerivative1D(x => Math.sin(1000 * x), 0, 1)).toBeCloseTo(1000, 4)
  })
})
