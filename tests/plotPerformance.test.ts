import { expect, it } from 'vitest'
import { catalog } from '../src/data'
import { evaluateItem, sampleCartesian, sampleParametric } from '../src/engine'

it('bounds emitted samples and function calls on unresolved high-frequency curves', () => {
  let evaluations = 0
  const options = { width: 960, gesture: true }
  const oscillation = (x: number) => {
    evaluations++
    return Math.sin(1e7 * x)
  }
  const cartesian = sampleCartesian(oscillation, [-1, 1], 960, [], options)
  expect(cartesian.flat().length).toBeLessThanOrEqual(8000)
  expect(evaluations).toBeLessThanOrEqual(80000)
  evaluations = 0
  const plane = sampleParametric(t => ({ x: t, y: oscillation(t) }), [-1, 1], 960, [], options)
  expect(plane.flat().length).toBeLessThanOrEqual(6000)
  expect(evaluations).toBeLessThanOrEqual(12000)
})

it('reuses the cubic locus while gain changes and keeps every branch at the requested resolution', () => {
  const item = catalog.find(item => item.id === 'root-locus')!
  const first = evaluateItem(item, { K: 1 }, { variant: 1 })
  const next = evaluateItem(item, { K: 2 }, { variant: 1 })
  if (first.kind !== 'rootLocus' || next.kind !== 'rootLocus') throw Error('Expected a root locus')
  expect(next.currentPoles).not.toEqual(first.currentPoles)
  expect(next.branches).toBe(first.branches)
  expect(next.gains.length).toBeGreaterThanOrEqual(361)
  expect(next.gains.length).toBeLessThan(450)
  expect(next.branches.every(branch => branch.length === next.gains.length)).toBe(true)
})

it('completes a warm gesture sweep for roses, asymptotes, oscillations and accumulation functions', () => {
  const models = ['rose', 'tan', 'oscillation', 'gaussianIntegral', 'sincIntegral']
  const cases = models.map(model => {
    const item = catalog.find(entry => entry.config.variants.some(v => v.model === model))!
    const variant = item.config.variants.findIndex(v => v.model === model)
    return { model, item, variant, config: item.config.variants[variant] }
  })
  function sweep(fraction: number) {
    for (const { model, item, variant, config } of cases) {
      const params = Object.fromEntries(item.params.map(p => [p.key, p.min + (p.max - p.min) * fraction]))
      if (model === 'rose') params.n = 9
      const result = evaluateItem(item, params, {
        variant, domain: config.domain, visibleX: model === 'rose' ? [-5, 5] : config.domain,
        samples: 960, width: 960, gesture: true, yBounds: [-5, 5],
      })
      if (result.kind !== 'curves') throw Error('Expected curve series')
      for (const series of result.series) {
        expect(series.segments.reduce((n, segment) => n + segment.length, 0)).toBeLessThanOrEqual(8000)
      }
    }
  }
  sweep(0.5)
  const start = performance.now()
  for (let i = 0; i <= 6; i++) sweep(i / 6)
  // A generous wall-clock backstop supplements the deterministic work budgets on shared CI.
  expect(performance.now() - start).toBeLessThan(2000)
})
