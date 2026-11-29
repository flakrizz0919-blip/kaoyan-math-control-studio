import { expect, it } from 'vitest'
import { catalog } from '../src/data'
import { createSearchIndex } from '../src/engine'
const search = createSearchIndex(catalog)
it.each([
  ['范德蒙德', 'det-vandermonde'],
  ['fmd', 'det-vandermonde'],
  ['fandemengde', 'det-vandermonde'],
  ['genguiji', 'root-locus'],
  ['ggj', 'root-locus'],
  ['Nyquist', 'nyquist'],
  ['Cycloid', 'cycloid'],
  ['反余弦', 'inverse-trig'],
])('%s finds %s', (query, id) => {
  expect(search({ query }).items[0].id).toBe(id)
})
it('matches formulas, notes, pinyin with tones and fuzzy Latin queries', () => {
  expect(search({ query: '可分离变量方程' }).items.map((x) => x.id)).toContain('tractrix')
  expect(search({ query: 'fàn dé méng dé' }).items.map((x) => x.id)).toContain('det-vandermonde')
  expect(search({ query: 'cyclid' }).items.map((x) => x.id)).toContain('cycloid')
  expect(search({ query: 'arccot' }).items.map((x) => x.id)).toContain('inverse-trig')
})
it('combines facets, favorites, and self-excluding facet counts', () => {
  const filters = {
    subject: 'math2-linalg',
    category: '行列式实验',
    plotKind: 'determinant',
    frequency: 'high',
    tag: '等距节点',
    favoritesOnly: true,
  } as const
  const hits = search({ filters, favorites: ['det-vandermonde', 'det-tridiagonal', 'root-locus'] })
  expect(hits.items.map((i) => i.id)).toEqual(['det-vandermonde'])
  expect(hits.facets.tag['常系数三对角']).toBe(1)
  expect(hits.facets.favoritesOnly).toEqual({ true: 1, false: 1 })
  const subjects = search({ filters: { subject: ['auto-control', 'linear-control'] } })
  expect(subjects.total).toBe(catalog.filter((i) => i.subject.endsWith('control')).length)
  expect(subjects.facets.subject['math2-calculus']).toBeGreaterThan(30)
})
it('handles empty, unmatched and favorite-only queries and deterministic sorting', () => {
  expect(search().items).toEqual(catalog)
  expect(search({ query: '   ' }).total).toBe(catalog.length)
  expect(search({ query: 'zqxyzzqxy' }).total).toBe(0)
  expect(search({ filters: { favoritesOnly: true } }).total).toBe(0)
  const ordered = search({ sort: 'frequency' }).items
  expect(ordered[0].frequency).toBe('high')
  expect(ordered.at(-1)?.frequency).toBe('extended')
  expect(search({ sort: 'name' }).items.map((i) => i.name)).toEqual(
    [...catalog.map((i) => i.name)].sort(new Intl.Collator('zh-CN', { numeric: true }).compare),
  )
  expect(search({ sort: 'subject' }).items[0].subject).toBe('math2-calculus')
})
