import { expect, it } from 'vitest'
import { catalogById } from '../src/data'
import { cabs, evaluateItem, juryTable, mapSToZ, polyEval, szMap, zohStep } from '../src/engine'

it('maps left, imaginary, and right half planes and aliases frequencies at 2π/T', () => {
  const period = 0.4
  expect(cabs(mapSToZ({ re: -2, im: 3 }, period))).toBeCloseTo(Math.exp(-0.8), 12)
  expect(cabs(mapSToZ({ re: 0, im: 3 }, period))).toBeCloseTo(1, 12)
  expect(cabs(mapSToZ({ re: 2, im: 3 }, period))).toBeGreaterThan(1)
  const a = mapSToZ({ re: -2, im: 3 }, period)
  const b = mapSToZ({ re: -2, im: 3 + 2 * Math.PI / period }, period)
  expect(a.re).toBeCloseTo(b.re, 12)
  expect(a.im).toBeCloseTo(b.im, 12)
  const mapping = szMap(period, 0.5, 3, -0.5)
  expect(mapping.zPlane[2].segments[0].every(({ x, y }) =>
    Math.abs(Math.hypot(x, y) - Math.exp(-0.2)) < 1e-12)).toBe(true)
})

it('uses exact held-input samples for the open-loop step and shows sampled-feedback instability', () => {
  const fast = zohStep(0.1, 0.25, 2, 3, 81)
  const wd = Math.sqrt(4 - 0.25)
  const open = fast.series[1].segments[0]
  for (let k = 1; k <= 80; k++) {
    const t = k * 0.1
    const closedForm = 1 - Math.exp(-0.5 * t) * (Math.cos(wd * t) + 0.5 * Math.sin(wd * t) / wd)
    expect(open[2 * k].y).toBeCloseTo(closedForm, 12)
    expect(open[2 * k - 1].y).toBe(open[2 * k - 2].y)
    expect(open[2 * k - 1].x).toBe(open[2 * k].x)
  }
  expect(fast.radius).toBeLessThan(1)
  expect(fast.overshoot).toBeGreaterThan(0)
  const slow = zohStep(1.5, 0.25, 2, 3)
  expect(slow.radius).toBeGreaterThan(1)
  expect(slow.overshoot).toBeNull()
  const preset = evaluateItem(catalogById.get('discrete-zoh')!, {}, { preset: '慢采样失稳' })
  expect(preset.kind === 'zoh' && preset.radius).toBeGreaterThan(1)
})

it('builds the full Jury table, including lower-order checks', () => {
  const coefficients = [1, -1.2, 0.45, -0.05]
  const jury = juryTable(coefficients)
  expect(jury.stable).toBe(true)
  expect(jury.rows.map(row => row.order)).toEqual([3, 2, 1])
  for (const row of jury.rows) expect(row.reverse).toEqual([...row.forward].reverse())
  expect(jury.rows[1].forward[0]).toBeCloseTo(0.9975, 12)
  expect(jury.rows[1].forward[1]).toBeCloseTo(-1.1775, 12)
  expect(jury.rows[1].forward[2]).toBeCloseTo(0.39, 12)
  expect(jury.roots.every(z => cabs(z) < 1 && cabs(polyEval(coefficients, z)) < 1e-10)).toBe(true)
  const lateFailure = juryTable([1, 0, 1.5, 0])
  expect(lateFailure.checks.every(check => check.pass)).toBe(true)
  expect(lateFailure.rows[1].pass).toBe(false)
  expect(lateFailure.stable).toBe(false)
})

it.each([[1, -1], [1, 1], [1, 0, 1], [1, -0.5, 1, -0.5]])(
  'rejects strict stability with roots on the unit circle for %j …', (...coefficients) => {
    const jury = juryTable(coefficients)
    expect(jury.stable).toBe(false)
    expect(jury.roots.some(z => Math.abs(cabs(z) - 1) < 1e-8)).toBe(true)
  },
)

it('normalizes a negative leading sign and rejects degenerate polynomials', () => {
  expect(juryTable([-2, 1, 0]).stable).toBe(true)
  expect(juryTable([1, -1.5, 0, 0]).roots.some(z => cabs(z) > 1)).toBe(true)
  expect(() => juryTable([0, 0])).toThrow()
  expect(() => juryTable([1, Infinity])).toThrow()
})
