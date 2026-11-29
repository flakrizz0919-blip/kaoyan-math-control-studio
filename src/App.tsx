import { Activity as ReactActivity, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Orbit,
  BookOpen,
  LayoutList,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SlidersHorizontal,
  Star,
  Sun,
} from 'lucide-react'
import type { Parameters, SubjectId } from './types'
import { catalog, catalogById } from './data'
import { createSearchIndex, defaultParameters, evaluateItem } from './engine'
import { CURVE_SAMPLES } from './engine/curveDomain'
import type { CatalogSort, SearchFilters } from './engine/searchFilter'
import { SUBJECT_COLORS, SUBJECT_SHORT } from './ui/visualizers/plotHelpers'
import { KatexFormula } from './ui/components/KatexFormula'
import { SidebarCatalog } from './ui/components/SidebarCatalog'
import { StageViewport } from './ui/components/StageViewport'
import { InspectorPanel, ParameterControls } from './ui/components/InspectorPanel'
import { CommandPalette } from './ui/components/CommandPalette'
import { SandboxLab } from './ui/components/SandboxLab'
import { FlashcardQuiz } from './ui/components/FlashcardQuiz'
import { useActiveIndicator } from './ui/useActiveIndicator'
import { useNavigationMotion } from './ui/useNavigationMotion'

declare global {
  interface Window {
    mathControlDesktop?: { setTheme: (theme: 'dark' | 'light') => void }
  }
}

const STORAGE_FAVS = 'kaoyan-studio-favorites-v1'
const STORAGE_THEME = 'kaoyan-studio-theme-v1'

type MobileTab = 'stage' | 'controls' | 'catalog' | 'notes'
type Workspace = 'catalog' | 'sandbox' | 'quiz'
const mobileTabs: MobileTab[] = ['stage', 'controls', 'catalog', 'notes']
const workspaceTabs = [
  ['catalog', '图谱', '图谱'], ['sandbox', '自由沙盒', '沙盒'], ['quiz', '闪卡自测', '自测'],
] as const

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_FAVS)
    if (!raw) return new Set(['cycloid', 'det-vandermonde', 'transient-second', 'phase-general'])
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return new Set(parsed.filter((s) => typeof s === 'string'))
  } catch {}
  return new Set()
}

function loadTheme(): 'dark' | 'light' {
  try {
    const raw = localStorage.getItem(STORAGE_THEME)
    if (raw === 'light' || raw === 'dark') return raw
  } catch {}
  return 'dark'
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(loadTheme)
  const [favorites, setFavorites] = useState<Set<string>>(loadFavorites)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [mobileTab, setMobileTab] = useState<MobileTab>('stage')
  const [workspace, setWorkspace] = useState<Workspace>('catalog')

  const [quickOpen, setQuickOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(() => matchMedia('(max-width: 960px)').matches)
  const { shellRef, rapidNav, navigate, finishPendingNavigation } = useNavigationMotion(workspace, isMobile)
  const onSubViewSwitch = useCallback((direction: number, update: () => void) => navigate('subview', direction, update), [navigate])
  useEffect(() => {
    const media = matchMedia('(max-width: 960px)')
    const resize = () => { setIsMobile(media.matches); setQuickOpen(false) }
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])

  // Search & multi-facet filter state
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<SearchFilters>({})
  const [sort, setSort] = useState<CatalogSort>('relevance')

  // Active experiment state
  const [selectedId, setSelectedId] = useState<string>('transient-second')
  const [variantIndex, setVariantIndex] = useState(0)
  const [params, setParams] = useState<Parameters>(() =>
    defaultParameters(catalogById.get('transient-second') ?? catalog[0]),
  )

  // Animation sweep state
  const [animatingKey, setAnimatingKey] = useState<string | null>(null)
  const [selectedSweep, setSelectedSweep] = useState<string | null>(null)
  const [animSpeed, setAnimSpeed] = useState(1)
  const animDirRef = useRef<1 | -1>(1)
  const animFloatRef = useRef<number>(0)

  const searchIndex = useMemo(() => createSearchIndex(catalog), [])

  const searchResult = useMemo(
    () => searchIndex({ query, filters, sort, favorites }),
    [searchIndex, query, filters, sort, favorites],
  )

  const item = useMemo(
    () => catalogById.get(selectedId) ?? searchResult.items[0] ?? catalog[0],
    [selectedId, searchResult.items],
  )

  // Persist theme & apply attribute
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0c1621' : '#ffffff')
    window.mathControlDesktop?.setTheme(theme)
    try {
      localStorage.setItem(STORAGE_THEME, theme)
    } catch {}
  }, [theme])

  // Persist favorites
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FAVS, JSON.stringify(Array.from(favorites)))
    } catch {}
  }, [favorites])

  const selectItem = useCallback((id: string) => {
    const next = catalogById.get(id)
    if (!next) return
    const select = () => {
      setQuickOpen(false)
      setSelectedSweep(null)
      setSelectedId(id)
      setVariantIndex(0)
      setParams(defaultParameters(next))
      setAnimatingKey(null)
      setMobileTab('stage')
      setWorkspace('catalog')
    }
    if (workspace !== 'catalog') navigate('workspace', 1, select)
    else if (isMobile && mobileTab !== 'stage') navigate('mobile', -1, select)
    else if (id !== item.id || variantIndex !== 0) navigate('experiment', catalog.indexOf(next) < catalog.indexOf(item) ? -1 : 1, select)
    else select()
  }, [workspace, isMobile, mobileTab, item, variantIndex, navigate])

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const updateFilter = useCallback((patch: Partial<SearchFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }))
  }, [])

  const resetFilters = useCallback(() => {
    setQuery('')
    setFilters({})
    setSort('relevance')
  }, [])

  const handleParamChange = useCallback((key: string, value: number) => {
    setAnimatingKey(current => current === key ? null : current)
    setParams(prev => prev[key] === value ? prev : { ...prev, [key]: value })
  }, [])

  const handleApplyPreset = useCallback(
    (presetName: string) => {
      const preset = item.config.presets?.[presetName]
      if (!preset) return
      setAnimatingKey(null)
      setParams({ ...defaultParameters(item), ...preset })
    },
    [item],
  )

  const handleResetParams = useCallback(() => {
    setAnimatingKey(null)
    setParams(defaultParameters(item))
  }, [item])

  const handleToggleAnimate = useCallback(
    (key?: string) => {
      if (animatingKey && (!key || animatingKey === key)) {
        setAnimatingKey(null)
        return
      }
      const target = key ?? selectedSweep ?? item.params.find((p) => p.animatable !== false)?.key ?? null
      if (!target) return
      const def = item.params.find((p) => p.key === target)
      animFloatRef.current = params[target] ?? def?.defaultValue ?? 0
      animDirRef.current = 1
      setSelectedSweep(target)
      setAnimatingKey(target)
    },
    [animatingKey, item.params, params, selectedSweep],
  )

  const handleSelectAnimParam = useCallback(
    (key: string) => {
      const def = item.params.find((p) => p.key === key)
      setSelectedSweep(key)
      animFloatRef.current = params[key] ?? def?.defaultValue ?? 0
      if (animatingKey) setAnimatingKey(key)
    },
    [animatingKey, item.params, params],
  )

  // Smooth ping-pong parameter sweep animation loop
  useEffect(() => {
    if (!animatingKey) return
    const def = item.params.find((p) => p.key === animatingKey)
    if (!def) {
      setAnimatingKey(null)
      return
    }
    let raf = 0
    let last = performance.now()
    const span = def.max - def.min
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // Complete one full sweep across domain in ~4.2 seconds at 1x speed
      const speed = (span / 4.2) * animSpeed
      let next = animFloatRef.current + animDirRef.current * speed * dt
      if (next >= def.max) {
        next = def.max
        animDirRef.current = -1
      } else if (next <= def.min) {
        next = def.min
        animDirRef.current = 1
      }
      animFloatRef.current = next
      const snapped = Math.max(
        def.min,
        Math.min(def.max, Number((def.min + Math.round((next - def.min) / def.step) * def.step).toPrecision(10))),
      )
      setParams((prev) => (prev[animatingKey] === snapped ? prev : { ...prev, [animatingKey]: snapped }))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [animatingKey, animSpeed, item.params])

  const handleShortcut = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.isComposing) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (!e.repeat) {
        navigate('overlay')
        setPaletteOpen(open => !open)
      }
      return
    }
    if (e.key === 'Escape' && !paletteOpen) setQuickOpen(false)
    if (workspace !== 'catalog' || paletteOpen || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.target instanceof Element && e.target.closest('input, select, textarea, [contenteditable="true"]')) return
    if (e.code === 'Space' || e.key === ' ') {
      if (e.target instanceof Element && e.target.closest('button, [role="button"]')) return
      e.preventDefault()
      if (!e.repeat) handleToggleAnimate()
    } else if ((e.key === '[' || e.key === ']') && searchResult.items.length) {
      e.preventDefault()
      const items = searchResult.items
      const index = items.findIndex(entry => entry.id === item.id)
      const next = e.key === ']' ? index + 1 : (index < 0 ? items.length : index) - 1
      selectItem(items[(next + items.length) % items.length].id)
    }
  })
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      finishPendingNavigation()
      handleShortcut(event)
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [finishPendingNavigation])

  // Compute interactive view safely
  const view = useMemo(() => {
    const safeVariant = Math.min(variantIndex, item.config.variants.length - 1)
    const curve = item.plotKind === 'cartesian' || item.plotKind === 'parametric' || item.plotKind === 'polar'
    return evaluateItem(item, params, { variant: safeVariant, samples: curve ? CURVE_SAMPLES : undefined })
  }, [item, params, variantIndex])

  const activeSubject = typeof filters.subject === 'string' ? filters.subject : undefined
  const subjectNav = useActiveIndicator<HTMLElement>(activeSubject)
  const workspaceNav = useActiveIndicator<HTMLElement>(workspace)
  const mobileNav = useActiveIndicator<HTMLElement>(mobileTab)
  const activeVariant = item.config.variants[Math.min(variantIndex, item.config.variants.length - 1)]
  const isFav = favorites.has(item.id)
  const openTab = (tab: MobileTab) => {
    if (tab === mobileTab) return
    navigate('mobile', mobileTabs.indexOf(tab) < mobileTabs.indexOf(mobileTab) ? -1 : 1, () => {
      setQuickOpen(false)
      setMobileTab(tab)
    })
  }
  const switchWorkspace = (next: Workspace) => {
    if (next === workspace) return
    navigate('workspace', 1, () => {
      setAnimatingKey(null)
      setQuickOpen(false)
      setWorkspace(next)
    })
  }
  const parameterControls = {
    item, params, animatingKey, onParamChange: handleParamChange,
    onApplyPreset: handleApplyPreset, onToggleAnimate: handleToggleAnimate,
  }

  // Subject totals for header pills
  const subjectTotals = useMemo(() => {
    const map: Record<SubjectId, number> = {
      'math2-calculus': 0,
      'math2-linalg': 0,
      'auto-control': 0,
      'linear-control': 0,
    }
    for (const c of catalog) map[c.subject]++
    return map
  }, [])

  return (
    <div ref={shellRef} className="studio-shell" lang="zh-CN" data-subject={item.subject} data-rapid-nav={rapidNav}
      onClickCapture={finishPendingNavigation} onPointerDownCapture={finishPendingNavigation}>
      {/* Top Studio Header */}
      <header className="studio-header" data-workspace={workspace}>
        <button
          type="button"
          className="icon-btn sidebar-toggle"
          onClick={() => setSidebarOpen((v) => !v)}
          title={sidebarOpen ? '收起侧边目录' : '展开侧边目录'}
          aria-label="切换侧边栏"
        >
          {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
        </button>

        <div className="brand-group">
          <div className="brand-mark"><Orbit size={25} strokeWidth={1.5} /></div>
          <div className="brand-titles">
            <span className="brand-name">考研数二自控互动图谱</span>
            <span className="mobile-item-name">{workspace === 'catalog' ? item.name : '考研互动图谱'}</span>
            <span className="brand-sub">Mathematics &amp; Control Studio</span>
          </div>
        </div>

        <nav ref={subjectNav} className="header-subjects" aria-label="学科快捷切换">
          <button
            type="button"
            className={`subject-tab ${!activeSubject ? 'active' : ''}`}
            onClick={() => {
              if (activeSubject) navigate('subject', -1)
              updateFilter({ subject: undefined, category: undefined })
            }}
          >
            全部 <span className="tab-count">{catalog.length}</span>
          </button>
          {(['math2-calculus', 'math2-linalg', 'auto-control', 'linear-control'] as SubjectId[]).map((sub) => (
            <button
              key={sub}
              type="button"
              className={`subject-tab ${activeSubject === sub ? 'active' : ''}`}
              style={{ ['--tab-accent' as string]: SUBJECT_COLORS[sub] }}
              onClick={() => {
                const nextSub = activeSubject === sub ? undefined : sub
                updateFilter({ subject: nextSub, category: undefined })
                const first = nextSub && catalog.find((c) => c.subject === nextSub)
                if (first && item.subject !== nextSub) selectItem(first.id)
                else navigate('subject')
              }}
            >
              <span className="subject-dot" />
              {SUBJECT_SHORT[sub]}
              <span className="tab-count">{subjectTotals[sub]}</span>
            </button>
          ))}
        </nav>

        <div className="header-actions">
          <nav ref={workspaceNav} className="workspace-switch" aria-label="学习模式">
            {workspaceTabs.map(([id, label, short]) => (
              <button key={id} type="button" className="workspace-pill" aria-pressed={workspace === id}
                onClick={() => switchWorkspace(id)}>
                <span className="desktop-workspace-label">{label}</span>
                <span className="mobile-workspace-label">{short}</span>
              </button>
            ))}
          </nav>
          <button
            type="button"
            className="quick-search-trigger"
            onClick={() => { navigate('overlay'); setPaletteOpen(true) }}
            aria-label="快捷搜索" title="全局快捷搜索 (Ctrl+K)"
          >
            <Search size={14} />
            <span>搜索</span>
            <span className="kbd-badge">Ctrl K</span>
          </button>

          <button
            type="button"
            className={`icon-btn ${filters.favoritesOnly ? 'active' : ''}`}
            onClick={() => updateFilter({ favoritesOnly: !filters.favoritesOnly })}
            title="只看收藏实验"
            aria-label="收藏筛选"
          >
            <Star size={16} fill={filters.favoritesOnly ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? '切换到精装讲义' : '切换到星海示波器'}
            aria-label="切换主题"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <div className="workspace-frame">
      <ReactActivity mode={workspace === 'sandbox' ? 'visible' : 'hidden'}>
        <SandboxLab theme={theme} onSubViewSwitch={onSubViewSwitch} />
      </ReactActivity>
      <ReactActivity mode={workspace === 'quiz' ? 'visible' : 'hidden'}>
        <FlashcardQuiz catalog={catalog} favorites={favorites} subject={activeSubject ?? item.subject} theme={theme}
          rapidNav={rapidNav} onSubViewSwitch={onSubViewSwitch} />
      </ReactActivity>
      <ReactActivity mode={workspace === 'catalog' ? 'visible' : 'hidden'}>
      <div
        className={`studio-body ${sidebarOpen ? '' : 'sidebar-collapsed'}`}
        data-mobile-tab={mobileTab}
      >
        <SidebarCatalog
          items={searchResult.items}
          totalCatalogCount={catalog.length}
          selectedId={item.id}
          query={query}
          filters={filters}
          sort={sort}
          favorites={favorites}
          facets={searchResult.facets}
          onQueryChange={setQuery}
          onFilterChange={updateFilter}
          onResetFilters={resetFilters}
          onSortChange={setSort}
          onSelect={selectItem}
          onToggleFavorite={toggleFavorite}
        />

        <main className="stage-pane">
          {/* Experiment Hero Bar */}
          <section className="stage-hero">
            <div className="stage-hero-top">
              <div className="stage-title-block">
                <div className="subject-caption">
                  <span className="subject-dot" />{SUBJECT_SHORT[item.subject]}
                  <span className="caption-divider">/</span>{item.category}
                </div>
                <div className="stage-title-row">
                  <h1 className="stage-title" title={item.name}>{item.name}</h1>
                  <button
                    type="button"
                    className={`star-mini-btn ${isFav ? 'starred' : ''}`}
                    onClick={() => toggleFavorite(item.id)}
                    title={isFav ? '取消收藏' : '收藏此实验'}
                    aria-label={isFav ? '取消收藏' : '收藏此实验'}
                    aria-pressed={isFav}
                  >
                    <Star size={16} fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <span className="stage-english">{item.englishName}</span>
              </div>

              <div className="stage-formula-box">
                <KatexFormula tex={activeVariant?.formulaLatex ?? item.formulaLatex} />
              </div>
            </div>

            {item.config.variants.length > 1 && (
              <div className="variant-preset-bar" aria-label="模型变体">
                <span className="bar-label">模型变体</span>
                {item.config.variants.map((v, idx) => (
                  <button key={v.model + idx} type="button"
                    className={`chip ${variantIndex === idx ? 'active' : ''}`}
                    aria-pressed={variantIndex === idx}
                    onClick={() => {
                      if (idx !== variantIndex) navigate('experiment', idx < variantIndex ? -1 : 1, () => setVariantIndex(idx))
                    }}>{v.label}</button>
                ))}
              </div>
            )}
          </section>

          {/* Interactive Plot / Matrix / Control Viewport */}
          <StageViewport
            rapidNav={rapidNav}
            onSubViewSwitch={onSubViewSwitch}
            compactPlayback={isMobile}
            selectedSweep={selectedSweep}
            onParamChange={handleParamChange}
            quickOpen={quickOpen}
            onToggleQuick={isMobile && mobileTab === 'stage' && (item.params.length || item.config.presets)
              ? () => { navigate('overlay'); setQuickOpen(open => !open) } : undefined}
            quickControls={quickOpen && <ParameterControls {...parameterControls} quick />}
            item={item}
            variantIndex={Math.min(variantIndex, item.config.variants.length - 1)}
            view={view}
            params={params}
            animatingKey={animatingKey}
            animSpeed={animSpeed}
            theme={theme}
            onToggleAnimate={handleToggleAnimate}
            onSelectAnimParam={handleSelectAnimParam}
            onChangeSpeed={setAnimSpeed}
            onResetParams={handleResetParams}
          />
        </main>

        <InspectorPanel
          item={item}
          view={view}
          params={params}
          animatingKey={animatingKey}
          mobileSection={
            isMobile && mobileTab === 'controls' ? 'controls' : isMobile && mobileTab === 'notes' ? 'notes' : 'all'
          }
          onParamChange={handleParamChange}
          onApplyPreset={handleApplyPreset}
          onResetParams={handleResetParams}
          onToggleAnimate={handleToggleAnimate}
          onJumpItem={selectItem}
        />
      </div>

      {/* Android Mobile Bottom Tab Bar */}
      <nav ref={mobileNav} className="mobile-bottom-nav" aria-label="移动端主导航">
        <button
          type="button"
          className={`mobile-nav-btn ${mobileTab === 'stage' ? 'active' : ''}`}
          onClick={() => openTab('stage')}
        >
          <Activity size={18} />
          <span>图谱视图</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${mobileTab === 'controls' ? 'active' : ''}`}
          onClick={() => openTab('controls')}
        >
          <SlidersHorizontal size={18} />
          <span>参数调节</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${mobileTab === 'catalog' ? 'active' : ''}`}
          onClick={() => openTab('catalog')}
        >
          <LayoutList size={18} />
          <span>目录筛选</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${mobileTab === 'notes' ? 'active' : ''}`}
          onClick={() => openTab('notes')}
        >
          <BookOpen size={18} />
          <span>考点笔记</span>
        </button>
      </nav>
      </ReactActivity>
      </div>

      <CommandPalette
        open={paletteOpen}
        catalog={catalog}
        onClose={() => setPaletteOpen(false)}
        onSelect={selectItem}
      />
    </div>
  )
}
