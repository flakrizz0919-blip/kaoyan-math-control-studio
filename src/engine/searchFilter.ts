import type { CatalogItem, ExamFrequency, PlotKind, SubjectId } from '../types'

type Selection<T extends string> = T | readonly T[]
export interface SearchFilters {
  subject?: Selection<SubjectId>
  category?: Selection<string>
  plotKind?: Selection<PlotKind>
  frequency?: Selection<ExamFrequency>
  tag?: Selection<string>
  favoritesOnly?: boolean
}
export type CatalogSort = 'relevance' | 'frequency' | 'subject' | 'name'
export interface SearchOptions {
  query?: string
  filters?: SearchFilters
  sort?: CatalogSort
  favorites?: ReadonlySet<string> | readonly string[]
}
type Facet = 'subject' | 'category' | 'plotKind' | 'frequency' | 'tag'
const facets: Facet[] = ['subject', 'category', 'plotKind', 'frequency', 'tag']
const frequencies: Record<ExamFrequency, number> = { high: 0, core: 1, extended: 2 }
export const subjectOrder: SubjectId[] = ['math2-calculus', 'math2-linalg', 'auto-control', 'linear-control']
const normalize = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
const compact = (s: string) => normalize(s).replace(/[\s\\{}_^-]+/g, '')
function subsequence(word: string, query: string) {
  if (query.length < 3 || !/^[a-z0-9]+$/.test(query) || query.length > word.length) return 0
  let index = 0,
    first = -1,
    last = -1
  for (let i = 0; i < word.length && index < query.length; i++)
    if (word[i] === query[index]) {
      if (first < 0) first = i
      last = i
      index++
    }
  return index === query.length && last - first + 1 <= query.length * 2
    ? (query.length / (last - first + 1)) * 0.4
    : 0
}
function fields(item: CatalogItem): [string, number][] {
  const initials = item.pinyin
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
  const weighted: [string[], number][] = [
    [[item.name, item.englishName], 10],
    [[item.pinyin, initials, ...item.aliases], 9],
    [item.config.variants.flatMap((v) => [v.label, v.model, v.formulaLatex]), 7],
    [[item.formulaLatex, ...item.tags, ...(item.secondaryFormulasLatex ?? [])], 6],
    [[item.category, item.summary, ...item.keyProperties, ...item.examTips], 2],
  ]
  return weighted.flatMap(([texts, weight]) => texts.map((s): [string, number] => [compact(s), weight]))
}
function score(texts: [string, number][], tokens: string[]) {
  let total = 0
  for (const token of tokens) {
    let best = 0
    for (const [s, w] of texts) {
      const value =
        s === token ? 4 : s.startsWith(token) ? 2.5 : s.includes(token) ? 1.6 : subsequence(s, token)
      best = Math.max(best, w * value)
    }
    if (!best) return -1
    total += best
  }
  return total
}
const values = (item: CatalogItem, key: Facet) => (key === 'tag' ? item.tags : [item[key]])
/** Build once for a catalog. Facet counts honor the query, favorites and all other active facets. */
export function createSearchIndex(items: readonly CatalogItem[]) {
  const index = items.map((item, order) => ({ item, order, texts: fields(item) }))
  const collator = new Intl.Collator('zh-CN', { numeric: true })
  return (options: SearchOptions = {}) => {
    const filters = options.filters ?? {},
      tokens = (options.query ?? '').trim().split(/\s+/).map(compact).filter(Boolean)
    const favorites = new Set(options.favorites)
    const counts: Record<Facet, Record<string, number>> = {
      subject: {},
      category: {},
      plotKind: {},
      frequency: {},
      tag: {},
    }
    const favoriteCounts = { true: 0, false: 0 }
    const hits: { item: CatalogItem; score: number; order: number }[] = []
    for (const { item, order, texts } of index) {
      const relevance = score(texts, tokens)
      if (relevance < 0) continue
      const excluded = facets.filter((key) => {
        const active = filters[key],
          choices = typeof active === 'string' ? [active] : active
        return choices?.length && !values(item, key).some((v) => (choices as readonly string[]).includes(v))
      })
      if (!excluded.length) {
        favoriteCounts.false++
        if (favorites.has(item.id)) favoriteCounts.true++
      }
      if (filters.favoritesOnly && !favorites.has(item.id)) continue
      if (!excluded.length) hits.push({ item, score: relevance, order })
      for (const key of facets)
        if (excluded.every((f) => f === key)) {
          for (const v of new Set(values(item, key))) counts[key][v] = (counts[key][v] ?? 0) + 1
        }
    }
    hits.sort((a, b) => {
      switch (options.sort ?? 'relevance') {
        case 'relevance':
          return b.score - a.score || a.order - b.order
        case 'frequency':
          return (
            frequencies[a.item.frequency] - frequencies[b.item.frequency] ||
            b.score - a.score ||
            a.order - b.order
          )
        case 'subject':
          return (
            subjectOrder.indexOf(a.item.subject) - subjectOrder.indexOf(b.item.subject) || a.order - b.order
          )
        case 'name':
          return collator.compare(a.item.name, b.item.name) || a.order - b.order
      }
    })
    return {
      items: hits.map((h) => h.item),
      total: hits.length,
      facets: { ...counts, favoritesOnly: favoriteCounts },
    }
  }
}
export const searchCatalog = (items: readonly CatalogItem[], options: SearchOptions = {}) =>
  createSearchIndex(items)(options)
