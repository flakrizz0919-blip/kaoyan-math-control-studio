import { memo, useEffect, useRef, useState } from 'react'
import { Library, SlidersHorizontal, Search, Star, X } from 'lucide-react'
import type { CatalogItem, ExamFrequency, PlotKind, SubjectId } from '../../types'
import type { CatalogSort, SearchFilters } from '../../engine/searchFilter'
import { SUBJECT_COLORS, SUBJECT_SHORT } from '../visualizers/plotHelpers'
import { KatexFormula } from './KatexFormula'

interface SidebarCatalogProps {
  items: CatalogItem[]
  totalCatalogCount: number
  selectedId: string
  query: string
  filters: SearchFilters
  sort: CatalogSort
  favorites: ReadonlySet<string>
  facets: {
    subject: Record<string, number>
    category: Record<string, number>
    plotKind: Record<string, number>
    frequency: Record<string, number>
    favoritesOnly: { true: number; false: number }
  }
  onQueryChange: (q: string) => void
  onFilterChange: (patch: Partial<SearchFilters>) => void
  onResetFilters: () => void
  onSortChange: (sort: CatalogSort) => void
  onSelect: (id: string) => void
  onToggleFavorite: (id: string) => void
}

const FREQ_LABELS: Record<ExamFrequency, string> = {
  high: '高频',
  core: '基础',
  extended: '拓展',
}

const PLOT_KIND_LABELS: Record<PlotKind, string> = {
  cartesian: '直角坐标曲线',
  parametric: '参数方程曲线',
  polar: '极坐标曲线',
  surface3d: '三维曲面/等高线',
  matrix2d: '线性变换',
  determinant: '行列式实验室',
  eigen2d: '特征值与对角化',
  quadraticForm: '二次型曲面',
  linearSystem: '线性方程组',
  controlSystem: '经典控制多视图',
  discreteControl: '离散控制实验',
  rootLocus: '根轨迹',
  nonlinearity: '非线性描述函数',
  phasePortrait: '二维相轨线',
  stateTransition: '状态转移矩阵',
  controllability: '能控/能观性',
  polePlacement: '极点配置',
  observer: '状态观测器',
  lyapunov: '李雅普诺夫能量',
  canonicalForm: '状态空间标准型',
}

export const SidebarCatalog = memo(function SidebarCatalog({
  items,
  totalCatalogCount,
  selectedId,
  query,
  filters,
  sort,
  favorites,
  facets,
  onQueryChange,
  onFilterChange,
  onResetFilters,
  onSortChange,
  onSelect,
  onToggleFavorite,
}: SidebarCatalogProps) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const card = list.current?.querySelector<HTMLElement>('.selected')
    if (card && list.current) {
      const container = list.current.getBoundingClientRect()
      const rect = card.getBoundingClientRect()
      if (rect.top < container.top || rect.bottom > container.bottom)
        list.current.scrollTop += rect.top - container.top - 6
    }
  }, [items, selectedId])
  const activeSubject = typeof filters.subject === 'string' ? filters.subject : undefined
  const activeCategory = typeof filters.category === 'string' ? filters.category : undefined
  const activeFreq = typeof filters.frequency === 'string' ? filters.frequency : undefined
  const activePlotKind = typeof filters.plotKind === 'string' ? filters.plotKind : undefined

  const categories = Object.entries(facets.category).sort((a, b) => b[1] - a[1])
  const plotKinds = Object.entries(facets.plotKind).sort((a, b) => b[1] - a[1])
  const hasAnyFilter = Boolean(
    query.trim() || activeSubject || activeCategory || activeFreq || activePlotKind || filters.favoritesOnly,
  )

  return (
    <aside className="sidebar-pane" aria-label="函数与实验目录">
      <div className="catalog-heading">
        <h2><Library size={17} />实验目录</h2>
        <button type="button" className="filter-toggle" aria-expanded={filtersOpen} aria-controls="catalog-filters"
          onClick={() => setFiltersOpen(open => !open)}><SlidersHorizontal size={14} />筛选</button>
      </div>
      <div className="sidebar-search-box">
        <div className="search-input-wrap">
          <Search size={15} className="search-input-icon" />
          <input
            type="text"
            className="search-input"
            aria-label="搜索实验目录" placeholder="名称、公式或拼音首字母"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => onQueryChange('')}
              aria-label="清空搜索"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="catalog-filters" id="catalog-filters" hidden={!filtersOpen}>
          <div className="filter-row">
            <button
              type="button"
              className={`chip ${!activeSubject ? 'active' : ''}`}
              onClick={() => onFilterChange({ subject: undefined, category: undefined })}
            >
              全部学科 ({totalCatalogCount})
            </button>
            {(['math2-calculus', 'math2-linalg', 'auto-control', 'linear-control'] as SubjectId[]).map((sub) => (
              <button
                key={sub}
                type="button"
                className={`chip ${activeSubject === sub ? 'active' : ''}`}
                onClick={() =>
                  onFilterChange({
                    subject: activeSubject === sub ? undefined : sub,
                    category: undefined,
                  })
                }
              >
                <span className="subject-dot" style={{ background: SUBJECT_COLORS[sub] }} />
                {SUBJECT_SHORT[sub]} ({facets.subject[sub] ?? 0})
              </button>
            ))}
          </div>

          {(categories.length > 1 || activeCategory) && (
            <details className="filter-categories">
              <summary>分类 <span>{activeCategory ?? '全部'}</span></summary>
              <div className="filter-row">
                <button
                  type="button"
                  className={`chip ${!activeCategory ? 'active' : ''}`}
                  onClick={() => onFilterChange({ category: undefined })}
                >
                  全部分类
                </button>
                {categories.map(([cat, count]) => (
                  <button
                    key={cat}
                    type="button"
                    className={`chip ${activeCategory === cat ? 'active' : ''}`}
                    onClick={() => onFilterChange({ category: activeCategory === cat ? undefined : cat })}
                  >
                    {cat} ({count})
                  </button>
                ))}
              </div>
            </details>
          )}

          {/* Priority + Favorites + PlotKind + Sort */}
          <div className="filter-row">
            {(['high', 'core', 'extended'] as ExamFrequency[]).map((f) => (
              <button
                key={f}
                type="button"
                className={`chip ${activeFreq === f ? 'active' : ''}`}
                onClick={() => onFilterChange({ frequency: activeFreq === f ? undefined : f })}
              >
                {FREQ_LABELS[f]} ({facets.frequency[f] ?? 0})
              </button>
            ))}
            <button
              type="button"
              className={`chip ${filters.favoritesOnly ? 'active' : ''}`}
              onClick={() => onFilterChange({ favoritesOnly: !filters.favoritesOnly })}
            >
              <Star size={11} fill={filters.favoritesOnly ? 'currentColor' : 'none'} />
              收藏 ({facets.favoritesOnly.true})
            </button>
          </div>

          <div className="filter-selects">
            <select
              className="filter-select"
              aria-label="按视图类型筛选"
              value={activePlotKind ?? ''}
              onChange={(e) =>
                onFilterChange({ plotKind: (e.target.value || undefined) as PlotKind | undefined })
              }
            >
              <option value="">全部互动类型</option>
              {plotKinds.map(([pk, count]) => (
                <option key={pk} value={pk}>
                  {PLOT_KIND_LABELS[pk as PlotKind] ?? '其他视图'} ({count})
                </option>
              ))}
            </select>

            <select
              className="filter-select"
              aria-label="排序方式"
              value={sort}
              onChange={(e) => onSortChange(e.target.value as CatalogSort)}
            >
              <option value="relevance">默认/相关性</option>
              <option value="frequency">高频优先</option>
              <option value="subject">学科顺序</option>
              <option value="name">名称排序</option>
            </select>
          </div>
        </div>
      </div>
      <div className="catalog-meta-bar">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          {hasAnyFilter ? `匹配 ${items.length} / ${totalCatalogCount} 项` : `全部实验 · ${totalCatalogCount}`}
        </span>
        {hasAnyFilter && (
          <button type="button" className="text-link-btn" onClick={onResetFilters}>
            清空筛选
          </button>
        )}
      </div>

      <div className="catalog-list" ref={list}>
        {items.length === 0 ? (
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: 13,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              alignItems: 'center',
            }}
          >
            <span>未找到匹配的实验条目</span>
            <button type="button" className="chip active" onClick={onResetFilters}>
              重置全部筛选条件
            </button>
          </div>
        ) : (
          items.map((item) => {
            const isSelected = item.id === selectedId
            const isFav = favorites.has(item.id)
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                className={`catalog-card ${isSelected ? 'selected' : ''}`}
                style={{ ['--card-accent' as string]: SUBJECT_COLORS[item.subject] }}
                onClick={() => onSelect(item.id)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    onSelect(item.id)
                  }
                }}
              >
                <div className="catalog-card-top">
                  <div style={{ minWidth: 0 }}>
                    <div className="catalog-card-title">{item.name}</div>
                    <div className="catalog-card-en">{item.englishName}</div>
                  </div>
                  <button
                    type="button"
                    className={`star-mini-btn ${isFav ? 'starred' : ''}`}
                    aria-label={isFav ? '取消收藏' : '加入收藏'}
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleFavorite(item.id)
                    }}
                  >
                    <Star size={14} fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="catalog-card-formula">
                  <KatexFormula tex={item.formulaLatex} />
                </div>

                <div className="catalog-card-footer">
                  <span className={`freq-badge ${item.frequency}`}>{FREQ_LABELS[item.frequency]}</span>
                  <span className="mini-tag">{item.category}</span>
                  {item.config.variants.length > 1 && (
                    <span className="mini-tag">{item.config.variants.length} 变体</span>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </aside>
  )
})
