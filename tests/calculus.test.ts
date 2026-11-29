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
  expect(sampleParametric((t) => ({ x: t, y: t * t }), [-1, 1], 7)[0]).toHaveLength(7)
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
