import { useMemo } from 'react'
import type { Complex, Distribution, Series } from '../../types'
import type { BodePoint } from '../../engine/frequency'
import type { ComputedView } from '../../engine/evaluateItem'
import { CartesianCanvas, type PlotMarker, type ReferenceLine, type PlotUnderlay } from './CartesianCanvas'
import { formatNum } from '../components/MatrixCard'
import { computeRobustBounds, formatComplex } from './plotHelpers'

type ControlView = Extract<ComputedView, { kind: 'control' }>
type TransferView = Pick<ControlView, 'kind' | 'tf' | 'step' | 'impulse' | 'bode' | 'nyquist' | 'poles' | 'zeros'> &
  Partial<ControlView>
type SignalsView = Extract<ComputedView, { kind: 'signals' }>
type RootLocusView = Extract<ComputedView, { kind: 'rootLocus' }>
type NonlinearView = Extract<ComputedView, { kind: 'nonlinearity' }>

function bodeToSeries(points: BodePoint[], label: string, field: 'magnitudeDb' | 'phaseDeg'): Series {
  const segs: { x: number; y: number }[][] = []
  let current: { x: number; y: number }[] = []
  for (const pt of points) {
    const val = pt[field]
    if (val === null || !Number.isFinite(val)) {
      if (current.length) segs.push(current)
      current = []
    } else {
      current.push({ x: Math.log10(pt.omega), y: val })
    }
  }
  if (current.length) segs.push(current)
  return { label, segments: segs }
}

function nyquistToSeries(
  nyq: TransferView['nyquist'],
  labelPrefix = '',
): Series[] {
  const points = (segment: Complex[]) => segment.map(z => ({ x: z.re, y: z.im }))
  return [
    { label: `${labelPrefix}ω > 0`, segments: nyq.positiveSegments.map(points) },
    { label: `${labelPrefix}ω < 0 (对称支)`, segments: nyq.negativeSegments.map(points) },
  ]
}

function PoleZeroCanvas({
  poles,
  zeros,
  dampingSweep,
  animateKey,
  compact = false,
  theme,
}: {
  poles: Complex[]
  zeros: Complex[]
  animateKey?: string
  dampingSweep?: { zeta: number; poles: Complex[] }[] | null
  compact?: boolean
  theme?: 'dark' | 'light'
}) {
  const series = useMemo<Series[]>(() => {
    const list: Series[] = []
    if (dampingSweep?.length) {
      const b0 = dampingSweep.map((d) => ({ x: d.poles[0].re, y: d.poles[0].im }))
      const b1 = dampingSweep.map((d) => ({ x: d.poles[1].re, y: d.poles[1].im }))
      list.push({ label: '阻尼比扫掠轨线', segments: [b0, b1] })
    }
    return list
  }, [dampingSweep])

  const markers = useMemo<PlotMarker[]>(() => {
    const m: PlotMarker[] = []
    poles.forEach((p, i) =>
      m.push({
        x: p.re,
        y: p.im,
        shape: 'cross',
        tone: p.re > 1e-7 ? 'danger' : 'accent',
        pulse: !!dampingSweep,
        label: compact ? undefined : `p${i + 1}`,
      }),
    )
    zeros.forEach((z, i) =>
      m.push({
        x: z.re,
        y: z.im,
        shape: 'ring',
        tone: 'amber',
        label: compact ? undefined : `z${i + 1}`,
      }),
    )
    return m
  }, [poles, zeros, compact, dampingSweep])

  return (
    <CartesianCanvas
      series={series}
      markers={markers}
      animateKey={animateKey}
      referenceLines={[{ axis: 'x', value: 0, label: compact ? undefined : '虚轴 jω', tone: 'danger' }]}
      xLabel="Re(s)"
      yLabel="Im(s)"
      aspectEqual
      compact={compact}
      theme={theme}
    />
  )
}

function drawSettlingBand(target: number): PlotUnderlay {
  return (ctx, tf, colors) => {
    const { left } = tf.pad
    ctx.save()
    ctx.fillStyle = colors.green
    ctx.globalAlpha = 0.17
    ctx.fillRect(left, tf.toPxY(1.02 * target), tf.plotW, tf.toPxY(0.98 * target) - tf.toPxY(1.02 * target))
    ctx.globalAlpha = 0.65
    ctx.strokeStyle = colors.green
    ctx.lineWidth = 1
    ctx.setLineDash([4, 5])
    ctx.beginPath()
    for (const y of [0.95 * target, 1.05 * target]) {
      ctx.moveTo(left, tf.toPxY(y))
      ctx.lineTo(left + tf.plotW, tf.toPxY(y))
    }
    ctx.stroke()
    ctx.restore()
  }
}

function RootLocusCanvas({ view, theme, animateKey }: {
  view: RootLocusView; theme?: 'dark' | 'light'; animateKey?: string
}) {
  const point = (z: Complex) => ({ x: z.re, y: z.im })
  const series = view.branches.map((branch, i) => ({ label: '分支 ' + (i + 1), segments: [branch.map(point)] }))
  const markers: PlotMarker[] = [
    ...view.breakaways.map(b => ({ x: b.x, y: 0, shape: 'diamond' as const, tone: 'violet' as const })),
    ...view.crossings.filter(c => c.omega > 1e-6).flatMap(c =>
      [-1, 1].map(sign => ({ x: 0, y: sign * c.omega, tone: 'danger' as const }))),
    ...view.poles.map(z => ({ ...point(z), shape: 'cross' as const, tone: 'label' as const })),
    ...view.zeros.map(z => ({ ...point(z), shape: 'ring' as const, tone: 'amber' as const })),
    ...view.currentPoles.map(z => ({ ...point(z), pulse: true, shape: 'diamond' as const,
      tone: z.re > 1e-7 ? 'danger' as const : 'accent' as const })),
  ]
  const bounds = computeRobustBounds([
    ...markers, ...series.flatMap(s => s.segments[0].filter(p => Math.hypot(p.x, p.y) < 12)),
  ], { padRatio: 0.2, minSpan: 4, clampY: 12 })
  const underlay: PlotUnderlay = (ctx, tf, colors) => {
    ctx.save()
    ctx.fillStyle = colors.danger
    ctx.globalAlpha = 0.055
    const zero = tf.toPxX(0)
    ctx.fillRect(zero, tf.pad.top, Math.max(0, tf.pad.left + tf.plotW - zero), tf.plotH)
    ctx.globalAlpha = 0.55
    ctx.strokeStyle = colors.violet
    ctx.setLineDash([4, 5])
    if (Number.isFinite(view.centroid)) {
      for (const angle of view.asymptoteAngles) {
        const rad = angle * Math.PI / 180
        ctx.beginPath()
        ctx.moveTo(tf.toPxX(view.centroid), tf.toPxY(0))
        ctx.lineTo(tf.toPxX(view.centroid + 25 * Math.cos(rad)), tf.toPxY(25 * Math.sin(rad)))
        ctx.stroke()
      }
    }
    ctx.restore()
  }
  return (
    <div className="plot-stack">
      <CartesianCanvas series={series} markers={markers} directions="all" underlay={underlay}
        xLabel="Re(s)" yLabel="Im(s)" aspectEqual fixedBounds={bounds} animateKey={animateKey} theme={theme} />
      <div className="plot-readouts">
        <span>增益 K <b>{formatNum(view.gain, 2)}</b></span>
        {Number.isFinite(view.centroid) && <span>渐近线交点 σₐ <b>{formatNum(view.centroid, 2)}</b></span>}
        {!!view.breakaways.length && <span>分离点 <b>{view.breakaways.map(b => formatNum(b.x, 2)).join('，')}</b></span>}
        {view.crossings.filter(c => c.omega > 1e-5).map(c =>
          <span key={c.gain}>虚轴穿越 <b>±j{formatNum(c.omega, 2)} (K={formatNum(c.gain, 2)})</b></span>)}
      </div>
    </div>
  )
}

export function ControlVisualizer({
  view,
  subView,
  animateKey,
  theme,
}: {
  view: TransferView | SignalsView | RootLocusView | NonlinearView
  subView: string
  animateKey?: string
  theme?: 'dark' | 'light'
}) {

  if (view.kind === 'signals') {
    return (
      <CartesianCanvas
        series={view.series}
        distributions={view.impulses}
        xLabel="t (s)"
        yLabel="r(t)"
        animateKey={animateKey}
        theme={theme}
      />
    )
  }

  if (view.kind === 'rootLocus') {
    return <RootLocusCanvas view={view} animateKey={animateKey} theme={theme} />
  }

  if (view.kind === 'nonlinearity') {
    const ioSeries: Series[] = [{ label: '输入输出特性 y(x)', segments: [view.loop] }]
    const inverseSegments: Series['segments'] = []
    let branch: Series['segments'][number] = []
    for (const p of view.amplitudeCurve) {
      const magnitude = Math.hypot(p.re, p.im)
      const x = -(p.re / magnitude) / magnitude, y = (p.im / magnitude) / magnitude
      if (Number.isFinite(x) && Number.isFinite(y)) branch.push({ x, y })
      else if (branch.length) { inverseSegments.push(branch); branch = [] }
    }
    if (branch.length) inverseSegments.push(branch)
    const negInvSeries: Series[] = [{ label: '负倒描述函数 −1/N(A)', segments: inverseSegments }]
    const nMagSeries: Series[] = [
      {
        label: '|N(A)| 随幅值 A 变化',
        segments: [view.amplitudeCurve.map((p) => ({ x: p.amplitude, y: Math.hypot(p.re, p.im) }))],
      },
    ]

    return (
      <div className="dual-split">
        <div className="quad-cell">
          <div className="quad-cell-header">
            <span>静态/滞环输入输出特性 y(x)</span>
            <span style={{ color: 'var(--accent-primary)' }}>
              N(A) = {formatComplex(view.value, 3)}
            </span>
          </div>
          <CartesianCanvas animateKey={animateKey} series={ioSeries} xLabel="x" yLabel="y" theme={theme} />
        </div>
        <div className="quad-cell">
          <div className="quad-cell-header">
            <span>{subView === 'nyquist' ? '负倒描述函数轨迹 −1/N(A)' : '描述函数幅值 |N(A)|'}</span>
          </div>
          <CartesianCanvas
            animateKey={animateKey}
            series={subView === 'nyquist' ? negInvSeries : nMagSeries}
            xLabel={subView === 'nyquist' ? 'Re' : '输入幅值 A'}
            yLabel={subView === 'nyquist' ? 'Im' : '|N(A)|'}
            theme={theme}
          />
        </div>
      </div>
    )
  }

  // Standard classical control multi-view
  const stepSeries: Series[] = []
  const stepDists: Distribution[] = view.closedStep ? view.closedStep.distributions : view.step.distributions
  if (view.closedStep) {
    stepSeries.push({ label: '校正后闭环阶跃', segments: view.closedStep.segments })
    if (view.baselineClosedStep) {
      stepSeries.push({ label: '校正前闭环阶跃', segments: view.baselineClosedStep.segments })
    }
  } else {
    stepSeries.push({ label: '单位阶跃响应 c(t)', segments: view.step.segments })
    if (view.comparison) {
      stepSeries.push({ label: '基准系统对比', segments: view.comparison.step.segments })
    }
  }

  const target = view.secondOrder ? view.tf.num.at(-1)! / view.tf.den.at(-1)! : 1
  const stepRefLines: ReferenceLine[] = [{ axis: 'y', value: target, tone: 'green', dashed: false }]
  const stepGuides = view.secondOrder ? drawSettlingBand(target) : undefined
  const bandKey = view.secondOrder && <span className="band-key"><i />±2% <i />±5%</span>
  const stepMarkers: PlotMarker[] = []
  if (view.secondOrder?.peakTime && view.secondOrder.overshootPercent !== null) {
    stepMarkers.push({
      x: view.secondOrder.peakTime,
      y: target * (1 + view.secondOrder.overshootPercent / 100),
      label: `峰值 +${view.secondOrder.overshootPercent.toFixed(1)}%`,
      dropToAxis: true,
      tone: 'danger',
      shape: 'diamond',
    })
  }
  if (view.secondOrder?.settling2) {
    stepRefLines.push({
      axis: 'x',
      value: view.secondOrder.settling2,
      label: `tₛ(2%)=${view.secondOrder.settling2.toFixed(2)}s`,
      tone: 'amber',
    })
  }

  const impulseSeries: Series[] = [{ label: '单位冲激响应 h(t)', segments: view.impulse.segments }]
  if (view.comparison) impulseSeries.push({ label: '基准冲激', segments: view.comparison.impulse.segments })

  const bodeMagSeries: Series[] = [bodeToSeries(view.bode, '幅频 L(ω) dB', 'magnitudeDb')]
  const bodePhaseSeries: Series[] = [bodeToSeries(view.bode, '相频 φ(ω) deg', 'phaseDeg')]
  if (view.comparison) {
    bodeMagSeries.push(bodeToSeries(view.comparison.bode, '基准幅频', 'magnitudeDb'))
    bodePhaseSeries.push(bodeToSeries(view.comparison.bode, '基准相频', 'phaseDeg'))
  }

  const bodeMagRefs: ReferenceLine[] = [{ axis: 'y', value: 0, label: '0 dB', tone: 'danger' }]
  const bodePhaseRefs: ReferenceLine[] = [{ axis: 'y', value: -180, label: '-180°', tone: 'danger' }]
  if (view.margins?.gainCrossover) {
    const x = Math.log10(view.margins.gainCrossover)
    bodeMagRefs.push({ axis: 'x', value: x, label: `ωc=${formatNum(view.margins.gainCrossover, 2)}`, tone: 'green' })
    bodePhaseRefs.push({
      axis: 'x',
      value: x,
      label: view.margins.phaseMarginDeg !== null ? `γ=${formatNum(view.margins.phaseMarginDeg, 1)}°` : undefined,
      tone: 'green',
    })
  }
  if (view.margins?.phaseCrossover) {
    const x = Math.log10(view.margins.phaseCrossover)
    bodePhaseRefs.push({ axis: 'x', value: x, label: `ωg=${formatNum(view.margins.phaseCrossover, 2)}`, tone: 'amber' })
    bodeMagRefs.push({
      axis: 'x',
      value: x,
      label: view.margins.gainMarginDb !== null ? `h=${formatNum(view.margins.gainMarginDb, 1)}dB` : undefined,
      tone: 'amber',
    })
  }

  const nyquistSeries: Series[] = nyquistToSeries(view.nyquist)
  if (view.comparison) {
    nyquistSeries.push(...nyquistToSeries(view.comparison.nyquist, '基准 '))
  }
  // Frame the critical point and its neighborhood while retaining the full branches for inspection.
  const nyquistFrame = nyquistSeries.map(s => ({ ...s, segments: s.segments.map(segment =>
    segment.filter(p => Math.hypot(p.x, p.y) <= 25)) }))
  const nyquistMarkers: PlotMarker[] = [
    { x: -1, y: 0, shape: 'cross', tone: 'danger', label: '(-1, j0)', emphasis: true },
  ]

  if (subView === 'step') {
    return (
      <CartesianCanvas
        series={stepSeries}
        underlay={stepGuides} fillToAxis annotations={bandKey}
        distributions={stepDists}
        referenceLines={stepRefLines}
        markers={stepMarkers}
        xLabel="t (s)"
        yLabel="c(t)"
        animateKey={animateKey}
        theme={theme}
      />
    )
  }

  if (subView === 'impulse') {
    return (
      <CartesianCanvas
        series={impulseSeries}
        distributions={view.impulse.distributions}
        xLabel="t (s)"
        yLabel="h(t)"
        animateKey={animateKey}
        theme={theme}
      />
    )
  }

  if (subView === 'bode') {
    return (
      <div className="vertical-split">
        <div className="quad-cell">
          <div className="quad-cell-header">
            <span>Bode 对数幅频特性 L(ω) = 20 lg|G(jω)| (dB)</span>
            {view.margins?.gainMarginDb !== null && view.margins?.gainMarginDb !== undefined && (
              <span style={{ color: 'var(--accent-linear)' }}>
                幅值裕度 h = {formatNum(view.margins.gainMarginDb, 2)} dB
              </span>
            )}
          </div>
          <CartesianCanvas
            series={bodeMagSeries} animateKey={animateKey}
            referenceLines={bodeMagRefs}
            xLabel="ω (rad/s)"
            yLabel="dB"
            logX
            theme={theme}
          />
        </div>
        <div className="quad-cell">
          <div className="quad-cell-header">
            <span>Bode 对数相频特性 φ(ω) (deg)</span>
            {view.margins?.phaseMarginDeg !== null && view.margins?.phaseMarginDeg !== undefined && (
              <span style={{ color: 'var(--accent-secondary)' }}>
                相角裕度 γ = {formatNum(view.margins.phaseMarginDeg, 2)}°
              </span>
            )}
          </div>
          <CartesianCanvas
            series={bodePhaseSeries} animateKey={animateKey}
            referenceLines={bodePhaseRefs}
            xLabel="ω (rad/s)"
            yLabel="deg"
            logX
            theme={theme}
          />
        </div>
      </div>
    )
  }

  if (subView === 'nyquist') {
    return (
      <CartesianCanvas
        series={nyquistSeries} framingSeries={nyquistFrame}
        unitCircle directions="primary" animateKey={animateKey}
        markers={nyquistMarkers}
        xLabel="Re G(jω)"
        yLabel="Im G(jω)"
        aspectEqual
        theme={theme}
      />
    )
  }

  if (subView === 'pz') {
    return <PoleZeroCanvas animateKey={animateKey} poles={view.poles} zeros={view.zeros} dampingSweep={view.dampingSweep} theme={theme} />
  }

  if (subView === 'analysis' && (view.routh || view.steadyErrors)) {
    return (
      <div className="lab-scroll-view anim-enter">
        {view.routh && (
          <div className="inspector-section">
            <div className="section-title">
              劳斯表 · {view.model ? '闭环' : '分母'}右半平面根数 = {view.routh.rightHalfPlane}
              {view.routh.rightHalfPlane > 0 ? '（不稳定）'
                : view.routh.auxiliaryRows.length ? '（存在对称根，检查虚轴）' : '（稳定）'}
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>阶次</th>
                  {view.routh.rows[0].map((_, j) => (
                    <th key={j}>第 {j + 1} 列</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.routh.rows.map((row, i) => {
                  const deg = view.routh!.rows.length - 1 - i
                  const isAux = view.routh!.auxiliaryRows.includes(i)
                  return (
                    <tr key={i} className={isAux ? 'row-highlight' : ''}>
                      <td>
                        s^{deg} {isAux ? '(辅助多项式)' : ''}
                      </td>
                      {row.map((val, j) => (
                        <td
                          key={j}
                          style={{
                            color: j === 0 && val < 0 ? 'var(--accent-danger)' : undefined,
                            fontWeight: j === 0 ? 700 : 400,
                          }}
                        >
                          {formatNum(val, 3)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {view.steadyErrors && (
          <div className="inspector-section">
            <div className="section-title">
              静态误差系数与稳态误差 · 闭环{view.steadyErrors.stable ? '稳定' : '不稳定'}
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>典型输入</th>
                  <th>静态误差系数</th>
                  <th>稳态误差 e_ss</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {view.steadyErrors.errors.map((e) => (
                  <tr key={e.input}>
                    <td>{e.input}</td>
                    <td>{e.constant.infinite ? '∞' : formatNum(e.constant.value ?? 0, 3)}</td>
                    <td style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
                      {e.value === null ? '∞ / 发散' : formatNum(e.value, 4)}
                    </td>
                    <td>
                      {e.status === 'finite' ? '有限/零稳态误差' : e.status === 'unbounded' ? '稳态误差 ∞' : '闭环发散'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  // Default: Quad 2x2 Control Engineering Dashboard!
  return (
    <div className="quad-grid">
      <div className="quad-cell">
        <div className="quad-cell-header">
          <span>单位阶跃响应 c(t)</span>
          {view.secondOrder?.overshootPercent !== null && view.secondOrder?.overshootPercent !== undefined && (
            <span style={{ color: 'var(--accent-primary)' }}>
              σ% = {view.secondOrder.overshootPercent.toFixed(1)}%
            </span>
          )}
        </div>
        <CartesianCanvas
          series={stepSeries}
          underlay={stepGuides} fillToAxis annotations={bandKey}
          distributions={stepDists}
          referenceLines={stepRefLines}
          markers={stepMarkers}
          xLabel="t" animateKey={animateKey}
          yLabel="c(t)"
          compact
          theme={theme}
        />
      </div>
      <div className="quad-cell">
        <div className="quad-cell-header">
          <span>Bode 幅频特性 L(ω)</span>
          {view.margins?.phaseMarginDeg !== null && view.margins?.phaseMarginDeg !== undefined && (
            <span style={{ color: 'var(--accent-secondary)' }}>
              γ = {formatNum(view.margins.phaseMarginDeg, 1)}°
            </span>
          )}
        </div>
        <CartesianCanvas
          series={bodeMagSeries} animateKey={animateKey}
          referenceLines={bodeMagRefs}
          xLabel="lg ω"
          yLabel="dB"
          logX
          compact
          theme={theme}
        />
      </div>
      <div className="quad-cell">
        <div className="quad-cell-header">
          <span>Nyquist 极坐标图 G(jω)</span>
          {view.criterion && (
            <span style={{ color: view.criterion.Z === 0 ? 'var(--accent-secondary)' : 'var(--accent-danger)' }}>
              {view.criterion.critical ? '临界稳定' : `Z = ${view.criterion.Z}`}
            </span>
          )}
        </div>
        <CartesianCanvas
          series={nyquistSeries} framingSeries={nyquistFrame}
          unitCircle directions="primary" animateKey={animateKey}
          markers={nyquistMarkers}
          xLabel="Re"
          yLabel="Im"
          aspectEqual
          compact
          theme={theme}
        />
      </div>
      <div className="quad-cell">
        <div className="quad-cell-header">
          <span>s 平面零极点分布</span>
          <span style={{ color: 'var(--text-muted)' }}>
            {view.poles.length} 极点 / {view.zeros.length} 零点
          </span>
        </div>
        <PoleZeroCanvas animateKey={animateKey}
          poles={view.poles}
          zeros={view.zeros}
          dampingSweep={view.dampingSweep}
          compact
          theme={theme}
        />
      </div>
    </div>
  )
}
