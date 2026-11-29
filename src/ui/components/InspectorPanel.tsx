import { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Link2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import type { CatalogItem, ParamDef, Parameters } from '../../types'
import type { ComputedView } from '../../engine/evaluateItem'
import { catalogById, referencesBySubject } from '../../data'
import { KatexFormula } from './KatexFormula'
import { RangeControl } from './RangeControl'
import { formatNum } from './MatrixCard'
import { formatComplex } from '../visualizers/plotHelpers'

interface InspectorPanelProps {
  item: CatalogItem
  view: ComputedView
  params: Parameters
  animatingKey: string | null
  mobileSection?: 'all' | 'controls' | 'notes'
  onParamChange: (key: string, value: number) => void
  onApplyPreset: (presetName: string) => void
  onResetParams: () => void
  onToggleAnimate: (key: string) => void
  onJumpItem: (id: string) => void
}

function LiveMetricsBlock({ view }: { view: ComputedView }) {
  const cards: { label: string; value: string; tone?: 'ok' | 'warn' | 'bad' }[] = []

  if (view.kind === 'control') {
    if (view.secondOrder) {
      const m = view.secondOrder
      cards.push(
        {
          label: '稳定性',
          value: m.stability === 'stable' ? '渐近稳定' : m.stability === 'marginal' ? '临界等幅' : '发散不稳定',
          tone: m.stability === 'stable' ? 'ok' : m.stability === 'marginal' ? 'warn' : 'bad',
        },
        { label: '超调量 σ%', value: m.overshootPercent === null ? '—' : `${m.overshootPercent.toFixed(2)}%` },
        { label: '峰值时间 tₚ', value: m.peakTime === null ? '无峰值' : `${m.peakTime.toFixed(3)} s` },
        { label: '上升时间 tᵣ', value: m.riseTime === null ? '—' : `${m.riseTime.toFixed(3)} s` },
        { label: '调节时间 tₛ(2%)', value: m.settling2 === null ? '—' : `${m.settling2.toFixed(3)} s` },
        { label: '调节时间 tₛ(5%)', value: m.settling5 === null ? '—' : `${m.settling5.toFixed(3)} s` },
      )
    } else if (view.firstOrder) {
      const m = view.firstOrder
      cards.push(
        { label: '上升时间 10%→90%', value: `${m.rise10to90.toFixed(3)} s` },
        { label: '调节时间 tₛ(2%)', value: `${m.settling2.toFixed(3)} s` },
        { label: '调节时间 tₛ(5%)', value: `${m.settling5.toFixed(3)} s` },
        { label: '超调量 σ%', value: '0% (单调)' },
      )
    }
    if (view.margins) {
      const mg = view.margins
      cards.push(
        {
          label: '相角裕度 γ',
          value: mg.phaseMarginDeg === null ? '无穿越' : `${mg.phaseMarginDeg.toFixed(2)}°`,
          tone: mg.phaseMarginDeg !== null && mg.phaseMarginDeg > 0 ? 'ok' : 'bad',
        },
        {
          label: '幅值裕度 h (dB)',
          value: mg.gainMarginDb === null ? '无穿越' : `${mg.gainMarginDb.toFixed(2)} dB`,
          tone: mg.gainMarginDb !== null && mg.gainMarginDb > 0 ? 'ok' : 'bad',
        },
        { label: '剪切频率 ωc', value: mg.gainCrossover === null ? '—' : `${mg.gainCrossover.toFixed(3)} rad/s` },
        { label: '穿越频率 ωg', value: mg.phaseCrossover === null ? '—' : `${mg.phaseCrossover.toFixed(3)} rad/s` },
      )
    }
    if (view.criterion) {
      const cr = view.criterion
      cards.push(
        { label: '开环右极点 P', value: String(cr.P) },
        { label: '闭环右极点 Z', value: cr.critical ? '临界稳定' : String(cr.Z), tone: cr.Z === 0 ? 'ok' : 'bad' },
      )
    }
    if (view.pid) {
      cards.push(
        { label: '闭环稳态值', value: formatNum(view.pid.finalValue, 4), tone: 'ok' },
        { label: '稳态误差 e_ss', value: formatNum(view.pid.steadyError, 4) },
        {
          label: '阶跃超调 σ%',
          value: view.pid.overshootPercent === null ? '—' : `${view.pid.overshootPercent.toFixed(2)}%`,
        },
      )
    }
    if (!cards.length) {
      cards.push(
        { label: '极点', value: view.poles.length ? view.poles.map((z) => formatComplex(z)).join(', ') : '无' },
        { label: '零点', value: view.zeros.length ? view.zeros.map((z) => formatComplex(z)).join(', ') : '无' },
      )
    }
  } else if (view.kind === 'quadratic') {
    const a = view.analysis
    const defMap: Record<string, { text: string; tone: 'ok' | 'warn' | 'bad' }> = {
      positive: { text: '正定', tone: 'ok' },
      negative: { text: '负定', tone: 'bad' },
      indefinite: { text: '不定 (马鞍)', tone: 'warn' },
      semipositive: { text: '半正定', tone: 'warn' },
      seminegative: { text: '半负定', tone: 'warn' },
      zero: { text: '零二次型', tone: 'warn' },
    }
    const d = defMap[a.definiteness] ?? { text: '待判定', tone: 'warn' as const }
    cards.push(
      { label: '定性判定', value: d.text, tone: d.tone },
      { label: '惯性指数 (p, q)', value: `(${a.inertia.p}, ${a.inertia.q})` },
      { label: '特征值 λ₁, λ₂', value: a.eigenvalues.map((v) => formatNum(v, 2)).join(', ') },
      { label: '主轴旋转角', value: `${((a.angle * 180) / Math.PI).toFixed(1)}°` },
    )
  } else if (view.kind === 'transform2') {
    cards.push(
      { label: '行列式 det(A)', value: formatNum(view.det, 3), tone: Math.abs(view.det) < 1e-8 ? 'warn' : 'ok' },
      { label: '秩 rank(A)', value: String(view.rank) },
    )
  } else if (view.kind === 'eigen') {
    cards.push(
      { label: '迹 tr(A)', value: formatNum(view.eigen.trace, 3) },
      { label: '行列式 det(A)', value: formatNum(view.eigen.determinant, 3) },
      {
        label: '实域对角化',
        value: view.eigen.diagonalizableOverR ? '可相似对角化' : '不可实对角化',
        tone: view.eigen.diagonalizableOverR ? 'ok' : 'warn',
      },
      { label: '几何重数', value: String(view.eigen.geometricMultiplicity) },
    )
  } else if (view.kind === 'lyapunov') {
    cards.push(
      {
        label: 'P 正定性',
        value: view.positiveDefinite ? '正定 (渐近稳定)' : '非正定/无解',
        tone: view.positiveDefinite ? 'ok' : 'bad',
      },
      { label: '方程残差', value: view.residual === null ? '—' : view.residual.toExponential(1) },
    )
  }

  if (!cards.length) return null

  return (
    <div className="inspector-section">
      <div className="section-title">
        <Activity size={14} color="var(--accent-primary)" />
        实时计算指标
      </div>
      <div className="metrics-grid">
        {cards.map((c) => (
          <div key={c.label} className="metric-box">
            <span className="metric-label">{c.label}</span>
            <span className={`metric-value ${c.tone ?? ''}`}>{c.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function ParameterSlider({ def, value, active, onChange, onToggle }: {
  def: ParamDef
  value: number
  active: boolean
  onChange: (value: number) => void
  onToggle?: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const snap = (v: number) => Math.min(def.max, Math.max(def.min,
    Number((def.min + Math.round((v - def.min) / def.step) * def.step).toPrecision(12))))
  return (
    <div className="param-item" data-active={active || undefined}>
      <div className="param-header">
        <span className="param-label-group">
          <span className="param-symbol">{def.symbol}</span>{def.label}
        </span>
        <span className="param-value-group">
          <input type="number" className="numeric-input" aria-label={def.label + '精确值'}
            min={def.min} max={def.max} step={def.step} value={draft ?? value}
            onFocus={(e) => { setDraft(String(value)); e.currentTarget.select() }}
            onChange={(e) => {
              setDraft(e.target.value)
              if (e.currentTarget.validity.valid && Number.isFinite(e.currentTarget.valueAsNumber))
                onChange(snap(e.currentTarget.valueAsNumber))
            }}
            onBlur={(e) => {
              if (Number.isFinite(e.currentTarget.valueAsNumber)) onChange(snap(e.currentTarget.valueAsNumber))
              setDraft(null)
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          />
          {def.unit && <small>{def.unit}</small>}
          {onToggle && def.animatable !== false && (
            <button type="button" className="star-mini-btn" onClick={onToggle}
              aria-pressed={active} title={active ? '暂停动画' : '动态扫掠 ' + def.symbol}>
              {active ? <Pause size={12} /> : <Play size={12} />}
            </button>
          )}
        </span>
      </div>
      <RangeControl {...def} value={value} active={active} onChange={onChange} />
      <div className="slider-bounds"><span>{def.min}</span><span>{def.max}</span></div>
    </div>
  )
}

export function ParameterControls({ item, params, animatingKey, onApplyPreset, onParamChange, onToggleAnimate, quick }:
  Pick<InspectorPanelProps, 'item' | 'params' | 'animatingKey' | 'onApplyPreset' | 'onParamChange' | 'onToggleAnimate'> &
  { quick?: boolean }
) {
  const presets = Object.entries(item.config.presets ?? {})
  return (
    <>
      {presets.length > 0 && (
        <div className="preset-list" aria-label="典型预设">
          {presets.map(([name, overrides]) => (
            <button key={name} type="button" className="chip"
              aria-pressed={item.params.every(p => params[p.key] === (overrides[p.key] ?? p.defaultValue))}
              onClick={() => onApplyPreset(name)}>{name}</button>
          ))}
        </div>
      )}
      {(quick ? item.params.slice(0, 3) : item.params).map(def => (
        <ParameterSlider key={item.id + def.key} def={def} value={params[def.key] ?? def.defaultValue}
          active={animatingKey === def.key} onChange={v => onParamChange(def.key, v)}
          onToggle={quick ? undefined : () => onToggleAnimate(def.key)} />
      ))}
      {!item.params.length && !presets.length && (
        <div className="fixed-model-note">本实验为固定解析模型。</div>
      )}
    </>
  )
}

export function InspectorPanel({
  item,
  view,
  params,
  animatingKey,
  mobileSection = 'all',
  onParamChange,
  onApplyPreset,
  onResetParams,
  onToggleAnimate,
  onJumpItem,
}: InspectorPanelProps) {
  const showControls = mobileSection === 'all' || mobileSection === 'controls'
  const showNotes = mobileSection === 'all' || mobileSection === 'notes'
  const refs = referencesBySubject[item.subject] ?? []

  return (
    <aside className="inspector-pane" aria-label="参数与考研笔记">
      {showControls && (
        <>
          <div className="inspector-section">
            <div className="section-header">
              <div className="section-title">
                <SlidersHorizontal size={14} color="var(--accent-primary)" />
                交互参数控制
              </div>
              {item.params.length > 0 && (
                <button type="button" className="text-link-btn" onClick={onResetParams}>
                  <RotateCcw size={11} style={{ marginRight: 3, verticalAlign: -1 }} />
                  重置
                </button>
              )}
            </div>

            <ParameterControls item={item} params={params} animatingKey={animatingKey}
              onParamChange={onParamChange} onApplyPreset={onApplyPreset} onToggleAnimate={onToggleAnimate} />
          </div>

          <LiveMetricsBlock view={view} />
        </>
      )}

      {showNotes && (
        <>
          <div className="inspector-section">
            <div className="section-title">
              <BookOpen size={14} color="var(--accent-secondary)" />
              核心性质与结论
            </div>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
              {item.summary}
            </p>
            <ul className="note-list">
              {item.keyProperties.map((prop, i) => (
                <li key={i}>{prop}</li>
              ))}
            </ul>

            {item.secondaryFormulasLatex && item.secondaryFormulasLatex.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                <span className="bar-label">关联公式</span>
                {item.secondaryFormulasLatex.slice(0, 4).map((tex, i) => (
                  <div key={i} className="stage-formula-box" style={{ fontSize: 12.5 }}>
                    <KatexFormula tex={tex} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="exam-tip-box">
            <div className="exam-tip-title">
              <AlertTriangle size={14} />
              考研高频考点与易错提醒
            </div>
            <ul className="note-list" style={{ color: 'var(--text-primary)' }}>
              {item.examTips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>

          {item.relatedIds && item.relatedIds.length > 0 && (
            <div className="inspector-section">
              <div className="section-title">
                <Link2 size={14} color="var(--accent-linalg)" />
                相关联动实验
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {item.relatedIds.map((rid) => {
                  const target = catalogById.get(rid)
                  if (!target) return null
                  return (
                    <button key={rid} type="button" className="chip" onClick={() => onJumpItem(rid)}>
                      {target.name}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {refs.length > 0 && (
            <div className="inspector-section" style={{ gap: 6 }}>
              <span className="bar-label">参考教材与标准来源</span>
              {refs.map((r) => (
                <div key={r.url} style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  • {r.title} — {r.coverage}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </aside>
  )
}
