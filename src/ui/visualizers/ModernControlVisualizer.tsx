import { CheckCircle2, XCircle } from 'lucide-react'
import type { ComputedView } from '../../engine/evaluateItem'
import type { Series } from '../../types'
import { CartesianCanvas, type PlotUnderlay } from './CartesianCanvas'
import { MatrixCard, formatNum } from '../components/MatrixCard'
import { drawArrow, formatComplex } from './plotHelpers'

type PhaseView = Extract<ComputedView, { kind: 'phase' }>
type TransitionView = Extract<ComputedView, { kind: 'transition' }>
type ReachabilityView = Extract<ComputedView, { kind: 'reachability' }>
type FeedbackView = Extract<ComputedView, { kind: 'feedback' }>
type ObserverView = Extract<ComputedView, { kind: 'observer' }>
type LyapunovView = Extract<ComputedView, { kind: 'lyapunov' }>
type CanonicalView = Extract<ComputedView, { kind: 'canonical' }>

export type ModernView =
  | PhaseView
  | TransitionView
  | ReachabilityView
  | FeedbackView
  | ObserverView
  | LyapunovView
  | CanonicalView

const EQUILIBRIUM_LABELS: Record<string, string> = {
  'stable-node': '渐近稳定节点',
  'unstable-node': '不稳定节点',
  saddle: '鞍点 (不稳定)',
  'stable-focus': '稳定焦点 (衰减螺旋)',
  'unstable-focus': '不稳定焦点 (发散螺旋)',
  center: '中心点 (李雅普诺夫稳定)',
  'stable-defective-node': '稳定退化节点 (若尔当块)',
  'unstable-defective-node': '不稳定退化节点 (若尔当块)',
  'stable-star-node': '稳定星形节点',
  'unstable-star-node': '不稳定星形节点',
  'line-of-equilibria': '平衡直线 (奇异阵)',
  'plane-of-equilibria': '全平面平衡点 (零矩阵)',
}

const PHASE_BOUNDS = { minX: -2.6, maxX: 2.6, minY: -2.6, maxY: 2.6 }

function PhasePortraitCanvas({ view, theme, animateKey }: { view: PhaseView; theme?: 'dark' | 'light'; animateKey?: string }) {
  const field: PlotUnderlay = (ctx, tf, colors) => {
    ctx.save()
    ctx.globalAlpha = 0.6
    // Normalized vector field arrows
    for (const v of view.vectorField) {
      const mag = Math.hypot(v.dx, v.dy)
      if (mag < 1e-6) continue
      const len = 0.24
      const ux = (v.dx / mag) * len
      const uy = (v.dy / mag) * len
      drawArrow(
        ctx,
        tf.toPxX(v.x - ux * 0.4),
        tf.toPxY(v.y - uy * 0.4),
        tf.toPxX(v.x + ux * 0.6),
        tf.toPxY(v.y + uy * 0.6),
        colors.axis,
        1.1,
        5,
      )
    }

    // Real eigenvector invariant lines
    view.eigen.values.forEach((lam, idx) => {
      if (Math.abs(lam.im) > 1e-7) return
      const vec = view.eigen.vectors[idx]
      ctx.save()
      ctx.strokeStyle = colors.amber
      ctx.setLineDash([5, 5])
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(tf.toPxX(-vec[0].re * 5), tf.toPxY(-vec[1].re * 5))
      ctx.lineTo(tf.toPxX(vec[0].re * 5), tf.toPxY(vec[1].re * 5))
      ctx.stroke()
      ctx.restore()
    })

    ctx.restore()
  }
  const series = view.trajectories.map((path, i) => ({ label: '状态轨线 ' + (i + 1), segments: [path] }))
  return (
    <CartesianCanvas series={series} fixedBounds={PHASE_BOUNDS} aspectEqual underlay={field}
      flow={view.trajectories} xLabel="x₁" yLabel="x₂" animateKey={animateKey} theme={theme}
      showSeriesLegend={false} annotations={<>
        <span className="legend-item">{EQUILIBRIUM_LABELS[view.type] ?? '平衡点'}</span>
        <span className="legend-item">λ₁ = {formatComplex(view.eigen.values[0], 4, true)} · λ₂ = {formatComplex(view.eigen.values[1], 4, true)}</span>
      </>} />
  )
}

export function ModernControlVisualizer({
  view,
  animateKey,
  theme,
}: {
  view: ModernView
  animateKey?: string
  theme?: 'dark' | 'light'
}) {
  if (view.kind === 'phase') {
    return <PhasePortraitCanvas view={view} theme={theme} animateKey={animateKey} />
  }

  if (view.kind === 'transition') {
    const series: Series[] = view.elements.map((el) => ({
      label: `Φ${el.row + 1}${el.col + 1}(t)`,
      segments: [el.points],
    }))
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        <CartesianCanvas
          series={series}
          xLabel="t (s)"
          yLabel="Φᵢⱼ(t)"
          animateKey={animateKey}
          theme={theme}
        />
        <div
          style={{
            display: 'flex',
            gap: 10,
            padding: '8px 12px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-panel)',
            overflowX: 'auto',
          }}
        >
          <MatrixCard title="系统矩阵 A" matrix={view.A} />
          <MatrixCard title="Φ(1) = e^A" matrix={view.samples[Math.floor(view.samples.length / 4)].phi} />
        </div>
      </div>
    )
  }

  if (view.kind === 'reachability') {
    return (
      <div className="lab-scroll-view anim-enter">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <div className="metric-box">
            <span className="metric-label">能控性判定 rank(Qc)</span>
            <span className={`metric-value ${view.controllable ? 'ok' : 'bad'}`}>
              {view.controlRank}/{view.system.A.length} · {view.controllable ? '完全能控' : '不能控'}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">det(Qc)</span>
            <span className="metric-value">{formatNum(view.detQc, 3)}</span>
          </div>
          <div className="metric-box">
            <span className="metric-label">能观性判定 rank(Qo)</span>
            <span className={`metric-value ${view.observable ? 'ok' : 'bad'}`}>
              {view.observeRank}/{view.system.A.length} · {view.observable ? '完全能观' : '不能观'}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">det(Qo)</span>
            <span className="metric-value">{formatNum(view.detQo, 3)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <MatrixCard title="系统矩阵 A" matrix={view.system.A} />
          <MatrixCard title="输入向量 B" matrix={view.system.B.map((v) => [v])} />
          <MatrixCard title="输出向量 C" matrix={[view.system.C]} />
          <MatrixCard title="能控性矩阵 Qc = [B, AB]" matrix={view.Qc} determinantStyle />
          <MatrixCard title="能观性矩阵 Qo = [C; CA]" matrix={view.Qo} determinantStyle />
        </div>

        <div className="inspector-section">
          <div className="section-title">PBH 逐模态能控 / 能观性秩检验</div>
          <table className="data-table">
            <thead>
              <tr>
                <th>特征值模态 λ</th>
                <th>rank([λI − A, B])</th>
                <th>模态能控</th>
                <th>rank([λI − A; C])</th>
                <th>模态能观</th>
              </tr>
            </thead>
            <tbody>
              {view.pbh.map((m, idx) => {
                const n = view.system.A.length
                const cOk = m.controlRank >= n
                const oOk = m.observeRank >= n
                return (
                  <tr key={idx}>
                    <td>{formatComplex(m.lambda, 3)}</td>
                    <td>{m.controlRank}</td>
                    <td>
                      <span
                        style={{
                          color: cOk ? 'var(--accent-secondary)' : 'var(--accent-danger)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        {cOk ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                        {cOk ? '能控' : '不可控模态'}
                      </span>
                    </td>
                    <td>{m.observeRank}</td>
                    <td>
                      <span
                        style={{
                          color: oOk ? 'var(--accent-secondary)' : 'var(--accent-danger)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        {oOk ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                        {oOk ? '能观' : '不可观模态'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  if (view.kind === 'feedback') {
    const series: Series[] = [
      { label: '开环输出 y(t)', segments: [view.openResponse.map((s) => ({ x: s.t, y: s.output }))] },
    ]
    if (view.closedResponse) {
      series.unshift({
        label: '闭环状态反馈 y(t)',
        segments: [view.closedResponse.map((s) => ({ x: s.t, y: s.output }))],
      })
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        <CartesianCanvas series={series} xLabel="t (s)" yLabel="y(t)" animateKey={animateKey} theme={theme} />
        <div
          style={{
            display: 'flex',
            gap: 10,
            padding: '8px 12px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-panel)',
            overflowX: 'auto',
            alignItems: 'center',
          }}
        >
          {view.K ? (
            <MatrixCard title="Ackermann 反馈增益 K" matrix={[view.K]} />
          ) : (
            <div className="metric-box">
              <span className="metric-label">极点配置状态</span>
              <span className="metric-value bad">系统不能控，无法任意配置极点</span>
            </div>
          )}
          {view.closed && <MatrixCard title="闭环矩阵 A − BK" matrix={view.closed} />}
          <div className="metric-box">
            <span className="metric-label">闭环极点</span>
            <span className="metric-value ok">
              {view.closedPoles ? view.closedPoles.map((p) => formatComplex(p)).join(', ') : '—'}
            </span>
          </div>
        </div>
      </div>
    )
  }

  if (view.kind === 'observer') {
    const stateSeries: Series[] = [
      { label: '真实状态 x₁(t)', segments: [view.truth.map((s) => ({ x: s.t, y: s.state[0] }))] },
      ...(view.estimates
        ? [
            {
              label: '观测估计 x̂₁(t)',
              segments: [view.estimates.map((s) => ({ x: s.t, y: s.state[0] }))],
            },
          ]
        : []),
    ]
    const errSeries: Series[] = view.estimates
      ? [
          { label: '估计误差 e₁(t)', segments: [view.estimates.map((s) => ({ x: s.t, y: s.error[0] }))] },
          { label: '估计误差 e₂(t)', segments: [view.estimates.map((s) => ({ x: s.t, y: s.error[1] }))] },
        ]
      : []

    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        <div className="dual-split" style={{ flex: 1, minHeight: 0 }}>
          <div className="quad-cell">
            <div className="quad-cell-header">
              <span>真实状态 x₁(t) 与龙伯格观测估计 x̂₁(t)</span>
            </div>
            <CartesianCanvas animateKey={animateKey} series={stateSeries} xLabel="t (s)" yLabel="x₁" theme={theme} />
          </div>
          <div className="quad-cell">
            <div className="quad-cell-header">
              <span>观测误差收敛 e(t) = x(t) − x̂(t)</span>
            </div>
            <CartesianCanvas animateKey={animateKey} series={errSeries} xLabel="t (s)" yLabel="e(t)" theme={theme} />
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            gap: 10,
            padding: '8px 12px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-panel)',
            overflowX: 'auto',
          }}
        >
          {view.L ? (
            <MatrixCard title="观测器增益 L" matrix={view.L.map((v) => [v])} />
          ) : (
            <div className="metric-box">
              <span className="metric-label">观测器状态</span>
              <span className="metric-value bad">系统不能观，无法配置观测器极点</span>
            </div>
          )}
          {view.errorMatrix && <MatrixCard title="误差矩阵 A − LC" matrix={view.errorMatrix} />}
        </div>
      </div>
    )
  }

  if (view.kind === 'lyapunov') {
    const contourSeries: Series[] = [
      {
        label: '状态轨线 x(t)',
        segments: [view.trajectory.map((p) => ({ x: p.x[0], y: p.x[1], t: p.t }))],
      },
      ...view.contours
        .filter((c) => c.segments.length > 0)
        .map((c) => ({ label: `V(x)=${c.level}`, segments: c.segments })),
    ]
    const energySeries: Series[] = view.series
      ? [
          { label: '李雅普诺夫能量 V(t)', segments: [view.series.map((s) => ({ x: s.t, y: s.V }))] },
          { label: '能量变化率 dV/dt', segments: [view.series.map((s) => ({ x: s.t, y: s.dV }))] },
        ]
      : []

    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        <div className="dual-split" style={{ flex: 1, minHeight: 0 }}>
          <div className="quad-cell">
            <div className="quad-cell-header">
              <span>能量等高线 V(x)=xᵀPx 与相轨线穿切</span>
              <span style={{ color: view.positiveDefinite ? 'var(--accent-secondary)' : 'var(--accent-danger)' }}>
                {view.positiveDefinite ? 'P 正定 · 渐近稳定' : 'P 非正定 / 无唯一解'}
              </span>
            </div>
            <CartesianCanvas animateKey={animateKey} flow={contourSeries[0].segments} series={contourSeries} framingSeries={[
              { ...contourSeries[0], segments: contourSeries[0].segments.map(segment => segment.filter(p => Math.hypot(p.x, p.y) < 6)) },
              ...contourSeries.slice(1),
            ]} xLabel="x₁" yLabel="x₂" aspectEqual theme={theme} />
          </div>
          <div className="quad-cell">
            <div className="quad-cell-header">
              <span>能量函数 V(t) 与导数 V̇(t)</span>
            </div>
            <CartesianCanvas animateKey={animateKey} series={energySeries} xLabel="t (s)" yLabel="V, V̇" theme={theme} />
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            gap: 10,
            padding: '8px 12px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-panel)',
            overflowX: 'auto',
          }}
        >
          <MatrixCard title="系统矩阵 A" matrix={view.A} />
          <MatrixCard title="权矩阵 Q" matrix={view.Q} />
          {view.P && <MatrixCard title="李雅普诺夫解 P" matrix={view.P} />}
        </div>
      </div>
    )
  }

  // Canonical Forms Lab
  const formLabels: Record<CanonicalView['form'], string> = {
    companion: '能控标准型 (Companion)',
    observable: '能观标准型 (Observable)',
    modal: '对角标准型 (Modal)',
    jordan: '若尔当标准型 (Jordan)',
  }
  return (
    <div className="lab-scroll-view anim-enter">
      <div className="metric-box">
        <span className="metric-label">当前目标实现</span>
        <span className="metric-value" style={{ color: 'var(--accent-primary)' }}>
          {formLabels[view.form]} · {view.system ? '可实数实现' : '当前极点结构下不可按该实标准型实现（可调极点或切换若尔当型）'}
        </span>
      </div>

      {view.system && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <MatrixCard title="A 矩阵" matrix={view.system.A} />
          <MatrixCard title="B 列向量" matrix={view.system.B.map((v) => [v])} />
          <MatrixCard title="C 行向量" matrix={[view.system.C]} />
          <div className="metric-box" style={{ alignSelf: 'stretch', justifyContent: 'center' }}>
            <span className="metric-label">直接传递 D</span>
            <span className="metric-value">{formatNum(view.system.D, 3)}</span>
          </div>
        </div>
      )}

      <div className="inspector-section">
        <div className="section-title">基准能控标准型对照</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <MatrixCard title="基准矩阵 A" matrix={view.reference.A} />
          <MatrixCard title="基准输入 B" matrix={view.reference.B.map((v) => [v])} />
          <MatrixCard title="基准输出 C" matrix={[view.reference.C]} />
        </div>
      </div>
    </div>
  )
}
