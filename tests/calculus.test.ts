import { expect, it } from 'vitest'
import { catalogById } from '../src/data'
import {
  evaluateItem,
  implicitContour,
  integrate,
  project3D,
  sampleCartesian,
  sampleParametric,
  samplePolar,
  taylorCoefficients,
} from '../src/engine'

it('splits poles and finite jumps even when the grid straddles the discontinuity', () => {
  for (const [f, c] of [
    [Math.tan, Math.PI / 2],
    [(x: number) => 1 / x, 0],
    [Math.floor, 0],
    [Math.sign, 0],
  ] as const) {
    const segs = sampleCartesian(f, [c - 0.913, c + 0.77], 84)
    expect(segs.length).toBeGreaterThan(1)
    expect(segs.every((s) => !(s[0].x < c && s.at(-1)!.x > c))).toBe(true)
  }
  expect(sampleCartesian(Math.exp, [-2, 2], 50)).toHaveLength(1)
  expect(sampleCartesian((x) => 5e5 * x, [-1, 1], 100)).toHaveLength(1)
})
it('samples closed paths, implicit contours, rotations and signed integration', () => {
  const circle = samplePolar(() => 2, [0, Math.PI * 2], 81)[0]
  expect(circle.every((p) => Math.abs(Math.hypot(p.x, p.y) - 2) < 1e-10)).toBe(true)
  expect(sampleParametric((t) => ({ x: t, y: t * t }), [-1, 1], 7)[0]).toSatisfy((p: unknown[]) => p.length >= 801)
  const contour = implicitContour((x, y) => x * x + y * y, [-2, 2], [-2, 2], 1, 75)
  expect(contour.length).toBeGreaterThan(60)
  expect(Math.max(...contour.flat().map((p) => Math.abs(Math.hypot(p.x, p.y) - 1)))).toBeLessThan(0.002)
  const p = project3D({ x: 2, y: -1, z: 3 }, 0.7, 0.2)
  expect(Math.hypot(p.x, p.y, p.depth)).toBeCloseTo(Math.sqrt(14), 12)
  expect(integrate((x) => x * x, 1, 0)).toBeCloseTo(-1 / 3, 12)
})
it('matches Taylor coefficients at zero and a translated center', () => {
  expect(taylorCoefficients('taylorTan', 5)[5]).toBeCloseTo(2 / 15, 12)
  expect(taylorCoefficients('taylorPower', 3, 0, 0.5)).toEqual([1, 0.5, -0.125, 0.0625])
  for (const [key, f] of [
    ['taylorAtan', Math.atan],
    ['taylorLog', Math.log1p],
    ['taylorExp', Math.exp],
    ['taylorSin', Math.sin],
    ['taylorCos', Math.cos],
    ['taylorTan', Math.tan],
  ] as const) {
    const coef = taylorCoefficients(key, 8, 0.4),
      v = coef.reduceRight((s, x) => s * 0.04 + x, 0)
    expect(v).toBeCloseTo(f(0.44), 10)
  }
})
it('keeps removable holes, dense-set illustrations and two sheets distinct', () => {
  const view = evaluateItem(catalogById.get('important-limits')!)
  expect(view.kind === 'curves' && view.series[0].segments.every((s) => s.every((p) => p.x !== 0))).toBe(true)
  const dense = evaluateItem(catalogById.get('rational-examples')!, {}, { variant: 1 })
  expect(dense.kind === 'curves' && dense.series.every((s) => s.style === 'points')).toBe(true)
  const sheets = evaluateItem(catalogById.get('other-quadrics')!, {}, { variant: 1 })
  if (sheets.kind !== 'surface') throw Error('Expected surfaces')
  expect(sheets.surfaces).toHaveLength(2)
  expect(sheets.surfaces[1].rows.flat().every((p) => p && p.z <= -1)).toBe(true)
  const v = evaluateItem(catalogById.get('lagrange')!, { a: 2 })
  expect(v.kind === 'surface' && v.stationary.map((p) => p.z)).toEqual([4, 4, 8, 8])
})
it('retains negative cube roots and exact natural bases independently of decimal slider steps', () => {
  const root = evaluateItem(
    catalogById.get('power')!,
    { num: 2, den: 6 },
    { variant: 1, domain: [-8, -1], samples: 8 },
  )
  expect(root.kind === 'curves' && root.series[0].segments[0][0].y).toBe(-2)
  const log = evaluateItem(catalogById.get('logarithm')!, { base: 1 }, { variant: 1, domain: [1, Math.E] })
  expect(log.kind === 'curves' && log.series[0].segments[0].at(-1)?.y).toBe(1)
})


it('resolves a nine-petal rose and preserves its signed parameterization', () => {
  const view = evaluateItem(catalogById.get('rose')!, { n: 9 }, { width: 900 })
  if (view.kind !== 'curves') throw Error('Expected a rose')
  const points = view.series[0].segments.flat()
  expect(points.length).toBeGreaterThanOrEqual(801)
  expect(points.length).toBeLessThanOrEqual(6000)
  const tips = new Set(points.filter(p => Math.abs(Math.abs(p.r!) - 1) < 1e-12)
    .map(p => Math.round(Math.atan2(p.y, p.x) * 9 / (2 * Math.PI)) % 9))
  expect(tips.size).toBe(9)
  expect(points.some(p => p.r! < 0)).toBe(true)
  expect(points.every(p => Math.abs(p.r! - Math.cos(9 * p.theta!)) < 1e-12)).toBe(true)
})

it('resolves the two branches of the Euler limit and its far-field value', () => {
  const evaluate = (domain: [number, number]) => {
    const view = evaluateItem(catalogById.get('important-limits')!, {}, { variant: 1, domain })
    if (view.kind !== 'curves') throw Error('Expected Euler limit')
    return view.series[0].segments
  }
  const branches = evaluate([-1000, 1000])
  expect(branches.some(s => s[0].x < -1)).toBe(true)
  expect(branches.some(s => s.at(-1)!.x > 0)).toBe(true)
  expect(branches.every(s => s.every(p => p.x < -1) || s.every(p => p.x > 0))).toBe(true)
  for (const x of [-1e6, 1e6 - 1])
    expect(evaluate([x, x + 1])[0][0].y).toBeCloseTo(Math.E * (1 - 1 / (2 * x)), 10)
})

it('clips tangent branches cleanly and resolves alternating extrema near the oscillation origin', () => {
  const tan = evaluateItem(catalogById.get('trigonometric')!, {}, { variant: 2, domain: [-2, 2], yBounds: [-6, 6] })
  if (tan.kind !== 'curves') throw Error('Expected tangent')
  const middle = tan.series[0].segments.find(s => s[0].x < 0 && s.at(-1)!.x > 0)!
  expect(middle[0].y).toBeLessThan(-6)
  expect(middle.at(-1)!.y).toBeGreaterThan(6)
  for (const c of [-Math.PI / 2, Math.PI / 2]) {
    expect(tan.series[0].segments.every(s => s[0].x >= c || s.at(-1)!.x <= c)).toBe(true)
  }
  const item = [...catalogById.values()].find(i => i.config.variants.some(v => v.model === 'oscillation'))!
  const view = evaluateItem(item, { p: 0 }, { domain: [-0.05, 0.05], yBounds: [-1, 1], width: 800 })
  if (view.kind !== 'curves') throw Error('Expected oscillation')
  const samples = view.series[0].segments.flat()
  for (const sign of [-1, 1])
    expect(samples.filter(p => p.x > 0 && p.x < 0.02 && Math.abs(p.y - sign) < 1e-10).length).toBeGreaterThan(8)
  expect(samples.length).toBeLessThanOrEqual(8000)
  for (const domain of [[1e-5, 1.001e-5], [-1e-5, 1e-5]] as [number, number][]) {
    const narrow = evaluateItem(item, { p: 0 }, { domain, width: 800 })
    if (narrow.kind !== 'curves') throw Error('Expected oscillation')
    const local = narrow.series[0].segments.flat()
    expect(local.length).toBeGreaterThan(600)
    expect(local.length).toBeLessThanOrEqual(8000)
    expect(local[0].x).toBe(domain[0])
    expect(local.at(-1)!.x).toBe(domain[1])
    expect(local.some(p => p.y > 0.99)).toBe(true)
    expect(local.some(p => p.y < -0.99)).toBe(true)
  }
})

it('retains the whole Taylor polynomial while restricting the logarithm and power references', () => {
  for (const variant of [3, 6]) {
    const view = evaluateItem(catalogById.get('taylor')!, {}, { variant, domain: [-1000, 1000] })
    if (view.kind !== 'curves') throw Error('Expected Taylor curves')
    expect(view.series[0].segments.flat().every(p => p.x > -1)).toBe(true)
    expect(view.series[1].segments.flat()[0].x).toBe(-1000)
    expect(view.series[1].segments.flat().at(-1)!.x).toBe(1000)
  }
})

it('keeps far-field accumulations accurate and smooth offscreen sampling bounded', () => {
  const item = [...catalogById.values()].find(i => i.config.variants.some(v => v.model === 'sincIntegral'))!
  for (const [variant, expected] of [[0, Math.sqrt(Math.PI) / 2], [1, Math.PI / 2]]) {
    const view = evaluateItem(item, {}, { variant, domain: [1e6 - 1, 1e6] })
    if (view.kind !== 'curves') throw Error('Expected accumulation')
    expect(view.series[0].segments.flat().at(-1)!.y).toBeCloseTo(expected, 5)
  }
  let calls = 0
  sampleCartesian(x => { calls++; return Math.exp(x) }, [50, 700], 601, [], { yBounds: [-1, 1] })
  expect(calls).toBeLessThan(1300)
})


it('extends monotone plane curves and spiral shells into displaced Cartesian windows', () => {
  for (const id of ['cycloid', 'tractrix', 'archimedes', 'logSpiral']) {
    const item = [...catalogById.values()].find(i => i.config.variants.some(v => v.model === id))!
    const view = evaluateItem(item, {}, { visibleX: [150, 175], yBounds: [-100, 100], width: 800 })
    if (view.kind !== 'curves') throw Error('Expected plane curve')
    const samples = view.series[0].segments.flat()
    if (id === 'cycloid' || id === 'tractrix') {
      expect(samples[0].x).toBeLessThanOrEqual(150)
      expect(samples.at(-1)!.x).toBeGreaterThanOrEqual(175)
    } else expect(samples.some(p => Math.hypot(p.x, p.y) >= 175)).toBe(true)
    expect(samples.length).toBeLessThanOrEqual(6000)
  }
})

it('shows signed interior levels for both path-dependent limits', () => {
  const item = [...catalogById.values()].find(i => i.config.variants.some(v => v.model === 'limitParabolic'))!
  for (const variant of [0, 1]) {
    const view = evaluateItem(item, {}, { variant })
    if (view.kind !== 'surface') throw Error('Expected surface')
    expect(view.contours.filter(c => c.level < 0 && c.segments.length > 0).length).toBeGreaterThan(1)
    expect(view.contours.filter(c => c.level > 0 && c.segments.length > 0).length).toBeGreaterThan(1)
    expect(view.surfaces[0].rows).toHaveLength(55)
  }
})


it('retains the declared parameter ranges when refining the initial or reset camera', () => {
  for (const model of ['cycloid', 'archimedes', 'tractrix', 'logSpiral', 'folium']) {
    const item = [...catalogById.values()].find(i => i.config.variants.some(v => v.model === model))!
    const domain = item.config.variants[0].domain!
    const view = evaluateItem(item, {}, { visibleX: [-100, 100], yBounds: [-50, 50], width: 900, extendParameterDomain: false })
    if (view.kind !== 'curves') throw Error('Expected plane curve')
    const points = view.series[0].segments.flat()
    expect(points[0].t).toBe(domain[0])
    expect(points.at(-1)!.t).toBe(domain[1])
  }
})
