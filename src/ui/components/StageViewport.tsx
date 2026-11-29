import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Pause, Play, RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import type { CatalogItem, Parameters } from '../../types'
import { evaluateItem, type ComputedView } from '../../engine/evaluateItem'
import { cartesianDomain, DEFAULT_CURVE_DOMAIN, viewportSampleCount } from '../../engine/curveDomain'
import { useActiveIndicator } from '../useActiveIndicator'
import { useViewportSampling } from '../useViewportSampling'
import type { SwitchSubview } from '../useNavigationMotion'
import { simulateLti } from '../../engine/timeResponse'
import { CartesianCanvas } from '../visualizers/CartesianCanvas'
import { Surface3DCanvas } from '../visualizers/Surface3DCanvas'
import { LinearAlgebraCanvas } from '../visualizers/LinearAlgebraCanvas'
import { DeterminantVisualizer } from '../visualizers/DeterminantVisualizer'
import { ControlVisualizer } from '../visualizers/ControlVisualizer'
import { ModernControlVisualizer } from '../visualizers/ModernControlVisualizer'
import { DiscreteControlVisualizer } from '../visualizers/DiscreteControlVisualizer'
import { formatNum } from './MatrixCard'

const CURVE_READOUTS: Record<string, string> = {
  convergence: '敛散性', extremumX: '极值点 x', extremumY: '极值 y',
}

interface StageViewportProps {
  rapidNav?: boolean
  onSubViewSwitch: SwitchSubview
  selectedSweep?: string | null
  onParamChange: (key: string, value: number) => void
  quickOpen?: boolean
  onToggleQuick?: () => void
  quickControls?: ReactNode
  quiz?: boolean
  compactPlayback?: boolean
  item: CatalogItem
  variantIndex: number
  view: ComputedView
  params: Parameters
  animatingKey?: string | null
  animSpeed?: number
  theme: 'dark' | 'light'
  onToggleAnimate?: (paramKey?: string) => void
  onSelectAnimParam?: (paramKey: string) => void
  onChangeSpeed?: (speed: number) => void
  onResetParams?: () => void
}

function tabsForView(view: ComputedView): { id: string; label: string }[] {
  if (view.kind === 'surface' || view.kind === 'quadratic') {
    return [
      { id: '3d', label: '3D 可旋转曲面' },
      { id: 'contour', label: '2D 等高线' },
    ]
  }
  if (view.kind === 'control') {
    const tabs = [
      { id: 'quad', label: '四联总览' },
      { id: 'step', label: '阶跃响应' },
      { id: 'impulse', label: '冲激响应' },
      { id: 'bode', label: 'Bode 图' },
      { id: 'nyquist', label: 'Nyquist 图' },
      { id: 'pz', label: '零极点图' },
    ]
    if (view.routh || view.steadyErrors) {
      tabs.push({ id: 'analysis', label: view.routh ? '劳斯表' : '静态误差表' })
    }
    return tabs
  }
  if (view.kind === 'nonlinearity') {
    return [
      { id: 'mag', label: '描述函数幅值 |N(A)|' },
      { id: 'nyquist', label: '负倒特性 −1/N(A)' },
    ]
  }
  return []
}

function defaultTabForView(view: ComputedView): string {
  if (view.kind === 'surface' || view.kind === 'quadratic') return '3d'
  if (view.kind === 'control') {
    if (view.routh || view.steadyErrors) return 'analysis'
    if (view.model === 'margins') return 'bode'
    if (view.model === 'nyquist') return 'nyquist'
    if (view.model === 'secondOrder') return 'step'
    return 'quad'
  }
  if (view.kind === 'nonlinearity') return 'mag'
  return 'default'
}

export function StageViewport({
  item,
  variantIndex,
  rapidNav = false,
  onSubViewSwitch,
  selectedSweep,
  quickOpen = false,
  onToggleQuick,
  quickControls,
  quiz = false,
  compactPlayback = false,
  onParamChange,
  view,
  params,
  animatingKey,
  animSpeed = 1,
  theme,
  onToggleAnimate,
  onSelectAnimParam,
  onChangeSpeed,
  onResetParams,
}: StageViewportProps) {
  const tabs = tabsForView(view).filter(tab => !quiz || tab.id !== 'analysis')
  const plotKey = item.id + ':' + variantIndex
  const firstTab = defaultTabForView(view)
  const defaultTab = quiz && firstTab === 'analysis' ? 'step' : firstTab
  const [selection, setSelection] = useState({ plotKey, tab: defaultTab })
  if (selection.plotKey !== plotKey) setSelection({ plotKey, tab: defaultTab })
  const subView = selection.plotKey === plotKey ? selection.tab : defaultTab
  const tabRef = useActiveIndicator<HTMLDivElement>(plotKey + ':' + subView)

  // A burst stays fully drawn after its 260 ms timer expires.
  const entryKey = plotKey + ':' + subView
  const [entry, setEntry] = useState({ key: entryKey, skip: rapidNav })
  if (entry.key !== entryKey || (rapidNav && !entry.skip)) setEntry({ key: entryKey, skip: rapidNav })
  const animateKey = rapidNav || entry.skip ? undefined : entryKey

  const variant = item.config.variants[variantIndex]
  const initialDomain = variant.domain ?? DEFAULT_CURVE_DOMAIN
  const limits = useMemo(() => item.plotKind === 'cartesian'
    ? cartesianDomain(item.config.variants[variantIndex].model, initialDomain) : undefined, [item, variantIndex, initialDomain])
  const parameterized = item.plotKind === 'parametric' || item.plotKind === 'polar'
  const { sampledDomain, sampleWindow, onVisibleXRangeChange } = useViewportSampling(plotKey, initialDomain, limits, parameterized)
  const visibleSeries = useMemo(() => {
    if (view.kind !== 'curves' || !sampleWindow) return
    const gesture = sampleWindow.gesture || !!animatingKey
    const sampled = evaluateItem(item, params, {
      ...sampleWindow, gesture, variant: variantIndex, domain: sampledDomain,
      samples: viewportSampleCount(sampledDomain, initialDomain, undefined, sampleWindow.width, gesture),
    })
    return sampled.kind === 'curves' ? sampled.series : undefined
  }, [view, item, params, variantIndex, initialDomain, sampledDomain, sampleWindow, animatingKey])
  const animatableParams = item.params.filter((p) => p.animatable !== false)
  const activeAnimParam =
    animatableParams.find((p) => p.key === (animatingKey ?? selectedSweep)) ?? animatableParams[0] ?? null

  const quickButton = onToggleQuick && (
    <button type="button" className="quick-param-btn" aria-expanded={quickOpen}
      aria-controls="quick-parameters" onClick={onToggleQuick}>
      <SlidersHorizontal size={15} />调参
    </button>
  )

  const renderContent = () => {
    if (quiz && view.kind === 'determinant') {
      const series = view.entries.map((row, i) => ({
        label: '行 ' + (i + 1),
        segments: [row.map((y, j) => ({ x: j + 1, y }))],
      }))
      return <CartesianCanvas series={series} xLabel="j" yLabel="aᵢⱼ" theme={theme} showSeriesLegend={false} />
    }
    if (quiz && (view.kind === 'reachability' || view.kind === 'canonical')) {
      const system = view.kind === 'reachability' ? view.system : view.system ?? view.reference
      const samples = simulateLti(system, { end: 4 }).samples
      const series = [{ label: 'y(t)', segments: [samples.map(s => ({ x: s.t, y: s.output }))] }]
      return <CartesianCanvas series={series} xLabel="t" theme={theme} showSeriesLegend={false} />
    }
    switch (view.kind) {
      case 'curves':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
            <CartesianCanvas
              series={visibleSeries ?? view.series}
              framingSeries={view.series}
              viewKey={plotKey}
              initialXRange={variant.defaultView?.xRange ?? item.defaultView?.xRange ?? (item.plotKind === 'cartesian' ? initialDomain : undefined)}
              initialYRange={variant.defaultView?.yRange ?? item.defaultView?.yRange}
              onVisibleXRangeChange={onVisibleXRangeChange}
              xLabel="x"
              yLabel="y"
              aspectEqual={item.plotKind === 'polar' || item.plotKind === 'parametric'}
              polarGuides={item.plotKind === 'polar'}
              animateKey={animateKey}
              showSeriesLegend={!quiz}
              theme={theme}
            />
            {!quiz && (view.note || view.values) && (
              <div
                style={{
                  display: 'flex',
                  gap: 12,
                  padding: '6px 12px',
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-panel)',
                  borderTop: '1px solid var(--border-subtle)',
                  flexWrap: 'wrap',
                }}
              >
                {view.note && <span>{view.note}</span>}
                {view.values &&
                  Object.entries(view.values).map(([k, v]) => (
                    <span key={k} style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)' }}>
                      {CURVE_READOUTS[k] ?? '计算值'}　{typeof v === 'number' ? formatNum(v, 4) : v}
                    </span>
                  ))}
              </div>
            )}
          </div>
        )
      case 'surface':
        return (
          <Surface3DCanvas
            animateKey={animateKey}
            surfaces={view.surfaces}
            paths={view.paths}
            stationary={view.stationary}
            contours={view.contours}
            mode={subView === 'contour' ? 'contour' : '3d'}
            theme={theme}
          />
        )
      case 'quadratic':
        return (
          <Surface3DCanvas
            animateKey={animateKey}
            surfaces={[view.surface]}
            contours={view.contours}
            mode={subView === 'contour' ? 'contour' : '3d'}
            theme={theme}
          />
        )
      case 'transform2':
      case 'transform3':
      case 'eigen':
      case 'linearSystem':
        return <LinearAlgebraCanvas view={view} theme={theme} />
      case 'determinant':
        return <DeterminantVisualizer view={view}
          model={item.plotKind === 'determinant' ? item.config.variants[variantIndex].model : undefined}
          onParamChange={onParamChange} />
      case 'control':
      case 'signals':
      case 'rootLocus':
      case 'nonlinearity':
        return <ControlVisualizer view={view} subView={subView} animateKey={animateKey} theme={theme} />
      case 'szMap':
      case 'zoh':
      case 'jury':
        return <DiscreteControlVisualizer view={view} theme={theme} quiz={quiz} />
      case 'phase':
      case 'transition':
      case 'reachability':
      case 'feedback':
      case 'observer':
      case 'lyapunov':
      case 'canonical':
        return <ModernControlVisualizer view={view} animateKey={animateKey} theme={theme} />
    }
  }

  return (
    <div className={quiz ? 'viewport-card quiz-viewport' : 'viewport-card'}>
      {tabs.length > 0 && (
        <div className="viewport-toolbar">
          <div className="view-tabs" ref={tabRef}>
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`view-tab ${subView === tab.id ? 'active' : ''}`}
                aria-pressed={subView === tab.id}
                onClick={() => {
                  if (tab.id === subView) return
                  onSubViewSwitch(tabs.indexOf(tab) < tabs.findIndex(t => t.id === subView) ? -1 : 1,
                    () => setSelection({ plotKey, tab: tab.id }))
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="viewport-content">
        <Fragment key={view.kind === 'curves' ? 'curves' : plotKey}>{renderContent()}</Fragment>
      </div>

      {quickOpen && onToggleQuick && (
        <div className="quick-sheet-slot">
          <section className="quick-sheet" id="quick-parameters" aria-label="快捷调参">
            <div className="quick-sheet-heading"><strong>快捷调参</strong>
              <button type="button" className="icon-btn" onClick={onToggleQuick} aria-label="收起快捷调参"><X size={16} /></button>
            </div>
            <div className="quick-sheet-scroll">
              {animatableParams.length > 0 && (
                <label className="quick-speed">扫掠速度
                  <select aria-label="扫掠速度" value={animSpeed} onChange={e => onChangeSpeed?.(Number(e.target.value))}>
                    {[0.5, 1, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
                  </select>
                </label>
              )}
              {quickControls}
            </div>
          </section>
        </div>
      )}

      {/* Interactive Parameter Sweep Animation Bar */}
      {!quiz && animatableParams.length > 0 && (
        <div className={quickButton ? 'playback-bar has-quick' : 'playback-bar'}>
          <button
            type="button"
            className={`play-btn ${animatingKey ? 'playing' : ''}`}
            title="播放或暂停参数动画（空格）" aria-pressed={!!animatingKey}
            onClick={() => onToggleAnimate?.(activeAnimParam?.key)}
          >
            {animatingKey ? <Pause size={14} /> : <Play size={14} />}
            {animatingKey ? (compactPlayback ? '暂停' : '暂停扫掠') : (compactPlayback ? '扫掠' : '参数扫掠')}
          </button>

          <select
            className="playback-select"
            aria-label="动画扫描参数"
            value={activeAnimParam?.key ?? ''}
            onChange={(e) => onSelectAnimParam?.(e.target.value)}
          >
            {animatableParams.map((p) => (
              <option key={p.key} value={p.key}>
                {compactPlayback
                  ? p.symbol + '  ' + formatNum(params[p.key] ?? p.defaultValue, 2)
                  : p.symbol + ' · ' + p.label + '　' + formatNum(params[p.key] ?? p.defaultValue, 2)}
              </option>
            ))}
          </select>

          <div className="sweep-speeds">
            {[0.5, 1, 2].map((spd) => (
              <button
                key={spd}
                type="button"
                className={`chip ${animSpeed === spd ? 'active' : ''}`}
                onClick={() => onChangeSpeed?.(spd)}
              >
                {spd}×
              </button>
            ))}
          </div>

          <button
            type="button"
            className="chip reset-sweep"
            onClick={onResetParams}
            title="重置全部参数"
          >
            <RotateCcw size={12} />
            <span>重置</span>
          </button>
          {quickButton}
        </div>
      )}
      {!quiz && animatableParams.length === 0 && (
        <div className="playback-bar" style={{ justifyContent: 'space-between' }}>
          <span className="fixed-model-note">固定解析模型</span>
          {quickButton}
        </div>
      )}
    </div>
  )
}
