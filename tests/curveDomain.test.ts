import { expect, it } from 'vitest'
import { catalog, catalogById } from '../src/data'
import { evaluateItem } from '../src/engine'
import { cartesianDomainMin, CURVE_SAMPLES, viewportSampleCount, visibleSamplingDomain } from '../src/engine/curveDomain'
import type { CartesianModel, Range } from '../src/types'
import { createPlotTransform, traceCurve } from '../src/ui/visualizers/plotHelpers'

it.each<[string[], Range]>([
  [['power', 'rationalPower', 'exp', 'naturalExp', 'odeLinear', 'odeSeparable', 'catenary', 'folium'], [-6, 6]],
  [['log', 'naturalLog'], [0.005, 16]],
  [['sin', 'cos', 'tan', 'cot', 'sec', 'csc'], [-3 * Math.PI, 3 * Math.PI]],
  [['asin', 'acos'], [-1, 1]],
  [['atan', 'acot', 'asinh'], [-10, 10]],
  [['sinh', 'cosh', 'tanh', 'tractrix'], [-5, 5]],
  [['acosh'], [1, 12]], [['atanh'], [-0.995, 0.995]],
  [['abs', 'sign', 'floor', 'fraction', 'gaussian', 'gaussianIntegral', 'sincIntegral',
    'hook', 'witchRational', 'expInv', 'logisticJump', 'flatBump'], [-8, 8]],
  [['powerExpX'], [0.005, 3.5]], [['powerExpInv'], [0.05, 12]],
  [['limitSinc'], [-12, 12]], [['limitEuler'], [0.05, 80]], [['odeSecond'], [0, 10]], [['odeEuler'], [0.05, 8]],
  [['cycloid'], [0, 4 * Math.PI]], [['archimedes'], [0, 6 * Math.PI]], [['logSpiral'], [-2 * Math.PI, 4 * Math.PI]],
])('opens %j over the specified independent-variable interval', (models, range) => {
  const variants = catalog.flatMap(item => item.config.variants.map(v => ({ model: v.model, domain: v.domain })))
  for (const model of models) expect(variants.find(v => v.model === model)?.domain, model).toEqual(range)
})

it('frames the intercept, horizontal asymptote and exponential rise independently of their sampled extrema', () => {
  const item = catalogById.get('exponential')!
  expect(item.defaultView?.yRange).toEqual([-1.2, 12])
  const view = evaluateItem(item, {}, { variant: 1, samples: CURVE_SAMPLES })
  if (view.kind !== 'curves') throw Error('Expected the natural exponential curve')
  const points = view.series[0].segments[0]
  expect(points).toHaveLength(321)
  expect(points[0].y).toBeCloseTo(Math.exp(-6), 10)
  expect(points[160]).toEqual({ x: 0, y: 1 })
  expect(points.at(-1)!.y).toBeCloseTo(Math.exp(6), 10)
  expect(catalogById.get('logarithm')!.defaultView?.yRange).toEqual([-5, 5])
  for (const [id, start, end, yRange] of [
    ['trigonometric', 2, 6, [-6, 6]], ['hyperbolic', 0, 2, [-10, 10]],
    ['power-exp', 0, 1, [-0.2, 8]], ['power-exp', 1, 2, [-0.2, 2.2]],
  ] as const) {
    for (const v of catalogById.get(id)!.config.variants.slice(start, end)) expect(v.defaultView?.yRange).toEqual(yRange)
  }
})

it('buffers pans, refines a zoomed-in window and stops at the real branch and numerical limits', () => {
  expect(visibleSamplingDomain([-5, 5], [-6, 6])).toBeUndefined()
  expect(visibleSamplingDomain([-30, 30], [-6, 6])).toEqual([-39, 39])
  expect(visibleSamplingDomain([-31, 29], [-39, 39])).toBeUndefined()
  expect(visibleSamplingDomain([50, 51], [-120, 120])).toEqual([49.85, 51.15])
  expect(visibleSamplingDomain([-300, 300], [-6, 6])).toEqual([-120, 120])
  expect(visibleSamplingDomain([125, 130], [-120, 120])).toBeUndefined()
  for (const model of ['log', 'naturalLog', 'powerExpX', 'powerExpInv', 'odeEuler', 'limitEuler'] as const) {
    expect(cartesianDomainMin(model)).toBe(1e-4)
    expect(visibleSamplingDomain([-30, 30], [0.005, 16], cartesianDomainMin(model))?.[0]).toBe(1e-4)
  }
  expect(cartesianDomainMin('acosh')).toBe(1)
  expect(visibleSamplingDomain([-30, -20], [1, 12], 1)).toBeUndefined()
  const locked: CartesianModel[] = ['asin', 'acos', 'atanh', 'dirichlet', 'thomae', 'oscillation',
    'integralZero', 'integralInfinity', 'taylorAtan', 'taylorLog', 'taylorTan', 'taylorPower', 'taylorExp', 'taylorCos', 'taylorSin']
  for (const model of locked) expect(cartesianDomainMin(model)).toBeUndefined()
})

it('evaluates every expandable variant in wide and displaced viewports using only finite points', () => {
  for (const item of catalog) {
    if (item.plotKind !== 'cartesian') continue
    for (const [variant, v] of item.config.variants.entries()) {
      const min = cartesianDomainMin(v.model)
      if (min === undefined) continue
      for (const range of [[-30, 30], [65, 85]] as Range[]) {
        const domain: Range = [Math.max(min, range[0]), range[1]]
        const samples = viewportSampleCount(domain, v.domain!)
        const view = evaluateItem(item, {}, { variant, samples, domain })
        if (view.kind !== 'curves') throw Error('Expected curves')
        const points = view.series.flatMap(s => s.segments.flat())
        expect(points.length, v.model).toBeGreaterThan(1)
        expect(points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), v.model).toBe(true)
      }
    }
  }
})

it('keeps an exponential path drawable past the float range of Canvas and retains its edge crossing', () => {
  const bounds = { minX: 0, maxX: 120, minY: -1, maxY: 1 }
  const tf = createPlotTransform(bounds, 800, 600)
  const vertices: number[][] = []
  const record = (x: number, y: number) => vertices.push([x, y])
  const ctx = { moveTo: record, lineTo: record } as unknown as CanvasRenderingContext2D
  const points = [{ x: 0, y: 0 }, { x: 10, y: 1290 }, { x: 120, y: Math.exp(120) }]
  traceCurve(ctx, tf, bounds, points, points.length)
  expect(vertices[1]).toEqual([tf.toPxX(1), tf.toPxY(129)])
  expect(vertices.flat().every(v => Number.isFinite(v) && Math.abs(v) < 1e5)).toBe(true)
})
