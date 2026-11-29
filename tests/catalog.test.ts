import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { catalog, catalogById, subjectNames } from '../src/data'
import { evaluateItem, type ComputedView } from '../src/engine'
import type { CatalogItem, Parameters } from '../src/types'

function inspectNumbers(value: unknown, path = 'view'): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(path + ' = ' + value)
    return 1
  }
  if (value && typeof value === 'object')
    return Object.entries(value).reduce((n, [key, v]) => n + inspectNumbers(v, path + '.' + key), 0)
  return 0
}
function inspectView(view: ComputedView) {
  expect(inspectNumbers(view)).toBeGreaterThan(0)
  switch (view.kind) {
    case 'curves':
      expect(view.series.some((s) => s.segments.some((seg) => seg.length > 0))).toBe(true)
      break
    case 'surface':
      expect(view.surfaces.every((s) => s.rows.flat().some(Boolean))).toBe(true)
      break
    case 'control':
      expect(view.step.segments.flat().length).toBeGreaterThan(1)
      expect(view.impulse.segments.flat().length).toBeGreaterThan(1)
      expect(view.bode.length).toBeGreaterThan(1)
      expect(view.nyquist.positive.length).toBeGreaterThan(1)
      break
    case 'determinant':
      expect(view.entries.every((r) => r.length === view.entries.length)).toBe(true)
      break
    case 'rootLocus':
      expect(view.branches.every((branch) => branch.length === view.gains.length)).toBe(true)
      break
    case 'phase':
      expect(view.vectorField.length).toBeGreaterThan(1)
      expect(view.trajectories.length).toBeGreaterThan(1)
      break
    case 'canonical':
      expect(view.reference.A).toHaveLength(2)
      break
    case 'feedback':
      expect(view.openResponse.length).toBeGreaterThan(1)
      break
    case 'observer':
      expect(view.truth.length).toBeGreaterThan(1)
      break
    case 'lyapunov':
      expect(view.trajectory.length).toBeGreaterThan(1)
      break
    case 'eigen':
      expect(view.eigen.values).toHaveLength(2)
      break
    case 'transition':
      expect(view.elements).toHaveLength(4)
      break
    case 'reachability':
      expect(view.Qc).toHaveLength(2)
      expect(view.Qo).toHaveLength(2)
      break
    case 'signals':
      expect(view.series).toHaveLength(4)
      expect(view.impulses).toHaveLength(1)
      break
    case 'transform2':
      expect(view.unitSquare).toHaveLength(5)
      break
    case 'transform3':
      expect(view.edges).toHaveLength(12)
      break
    case 'linearSystem':
      expect(view.lines).toHaveLength(2)
      break
    case 'quadratic':
      expect(view.surface.rows.flat().length).toBeGreaterThan(4)
      break
    case 'nonlinearity':
      expect(view.loop.length).toBeGreaterThan(10)
      break
    case 'szMap':
      expect(view.sPlane).toHaveLength(3)
      expect(view.zPlane).toHaveLength(3)
      break
    case 'zoh':
      expect(view.series).toHaveLength(3)
      expect(view.poles).toHaveLength(2)
      break
    case 'jury':
      expect(view.checks).toHaveLength(3)
      expect(view.rows).toHaveLength(3)
      expect(view.roots).toHaveLength(3)
      break
    default: {
      const unhandled: never = view
      throw new Error(String(unhandled))
    }
  }
}
function paramCases(item: CatalogItem): Parameters[] {
  const bound = (key: 'min' | 'max') => Object.fromEntries(item.params.map((p) => [p.key, p[key]]))
  return [
    {},
    bound('min'),
    bound('max'),
    ...item.params.flatMap((p) => [{ [p.key]: p.min }, { [p.key]: p.max }]),
  ]
}
it('indexes all four subjects, plot families and unique stable identifiers', () => {
  expect(catalog).toHaveLength(105)
  expect(catalog.reduce((sum, item) => sum + item.config.variants.length, 0)).toBe(155)
  expect(catalogById.size).toBe(catalog.length)
  expect(new Set(catalog.map((i) => i.plotKind)).size).toBe(20)
  const minima = [30, 15, 20, 12]
  Object.keys(subjectNames).forEach((s, i) =>
    expect(catalog.filter((v) => v.subject === s).length).toBeGreaterThanOrEqual(minima[i]),
  )
})
describe.each(catalog)('$id', (item) => {
  it('has renderable formulas, study notes, valid parameters, presets and cross-references', () => {
    for (const key of ['id', 'name', 'englishName', 'pinyin', 'category', 'formulaLatex', 'summary'] as const)
      expect(item[key].trim()).toBeTruthy()
    for (const list of [item.tags, item.keyProperties, item.examTips]) {
      expect(list.length).toBeGreaterThan(0)
      expect(list.every((s) => s.trim())).toBe(true)
    }
    for (const formula of [
      item.formulaLatex,
      ...(item.secondaryFormulasLatex ?? []),
      ...item.config.variants.map((v) => v.formulaLatex),
    ])
      expect(() => katex.renderToString(formula, { throwOnError: true, strict: 'error' })).not.toThrow()
    expect(new Set(item.params.map((p) => p.key)).size).toBe(item.params.length)
    for (const p of item.params) {
      expect(p.min).toBeLessThan(p.max)
      expect(p.step).toBeGreaterThan(0)
      expect(p.defaultValue).toBeGreaterThanOrEqual(p.min)
      expect(p.defaultValue).toBeLessThanOrEqual(p.max)
      expect(
        [p.defaultValue, p.max].every(
          (x) => Math.abs((x - p.min) / p.step - Math.round((x - p.min) / p.step)) < 1e-8,
        ),
      ).toBe(true)
    }
    for (const id of item.relatedIds ?? []) expect(catalogById.has(id)).toBe(true)
    for (const p of Object.values(item.config.presets ?? {}))
      for (const [key, value] of Object.entries(p)) {
        const def = item.params.find((s) => s.key === key)
        expect(def).toBeDefined()
        expect(value).toBeGreaterThanOrEqual(def!.min)
        expect(value).toBeLessThanOrEqual(def!.max)
      }
  })
  for (const [variant, v] of item.config.variants.entries()) {
    it(v.label + ' runs at defaults, individual and simultaneous boundaries, and presets', () => {
      const options = { variant, samples: 29, gridSize: 11 }
      for (const params of paramCases(item)) inspectView(evaluateItem(item, params, options))
      for (const preset of Object.keys(item.config.presets ?? {}))
        inspectView(evaluateItem(item, {}, { ...options, preset }))
    })
  }
})
