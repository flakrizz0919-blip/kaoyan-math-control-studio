import { useMemo, useState } from 'react'
import type { StateSpace } from '../../../types'
import { parseConstant } from '../../../engine/expressionParser'
import { identity } from '../../../engine/matrix'
import { analyzeSandboxStateSpace } from '../../../engine/sandboxAlgebra'
import type { SwitchSubview } from '../../useNavigationMotion'
import { CartesianCanvas } from '../../visualizers/CartesianCanvas'
import { ModernControlVisualizer } from '../../visualizers/ModernControlVisualizer'
import { formatComplex } from '../../visualizers/plotHelpers'
import { MatrixCard } from '../MatrixCard'
import { KatexFormula } from '../KatexFormula'
import { MatrixEditor } from './MatrixEditor'
import { SandboxTabs } from './SandboxControls'

const presets: { label: string; system: StateSpace }[] = [
  { label: '欠阻尼振荡', system: { A: [[0, 1], [-4, -1.2]], B: [0, 1], C: [1, 0], D: 0 } },
  { label: '倒立摆', system: { A: [[0, 1], [9.81, -0.2]], B: [0, 1], C: [1, 0], D: 0 } },
  { label: '双积分器', system: { A: [[0, 1], [0, 0]], B: [0, 1], C: [1, 0], D: 0 } },
  { label: '不可控系统', system: { A: [[-1, 0], [0, -2]], B: [1, 0], C: [1, 1], D: 0 } },
  { label: '三阶串联', system: { A: [[0, 1, 0], [0, 0, 1], [-6, -11, -6]], B: [0, 0, 1], C: [6, 0, 0], D: 0 } },
]
const formatSystem = ({ A, B, C, D }: StateSpace) => ({
  A: A.map(row => row.map(String)), B: B.map(v => [String(v)]), C: [C.map(String)], D: String(D),
})

export function StateSpaceLab({ theme, onSubViewSwitch }: { theme: 'light' | 'dark'; onSubViewSwitch: SwitchSubview }) {
  const [form, setForm] = useState(() => formatSystem(presets[0].system))
  const [view, setView] = useState<'phase' | 'step' | 'ranks'>('phase')
  const n = form.A.length
  const result = useMemo(() => {
    try {
      return { data: analyzeSandboxStateSpace({
        A: form.A.map(row => row.map(parseConstant)), B: form.B.map(row => parseConstant(row[0])),
        C: form.C[0].map(parseConstant), D: parseConstant(form.D),
      }) }
    } catch (err) { return { error: (err as Error).message } }
  }, [form])
  const data = result.data
  return <div className="sandbox-layout">
    <section className="mode-panel lab-fields" aria-label="状态空间设置">
      <KatexFormula tex={'\\dot{\\mathbf{x}}=A\\mathbf{x}+Bu,\\quad y=C\\mathbf{x}+Du'} />
      <label>系统阶数<select value={n} onChange={e => {
        const size = Number(e.currentTarget.value)
        setForm({
          A: identity(size).map((row, i) => row.map((v, j) => form.A[i]?.[j] ?? String(-v))),
          B: Array.from({ length: size }, (_, i) => form.B[i] ?? ['0']),
          C: [Array.from({ length: size }, (_, j) => form.C[0][j] ?? '0')], D: form.D,
        })
      }}><option value={2}>2 × 2</option><option value={3}>3 × 3</option></select></label>
      <div className="sandbox-state-grid">
        {(['A', 'B', 'C'] as const).map(name => <div className="sandbox-matrix-field" key={name}>
          <span>{name === 'A' ? '系统矩阵 A' : name === 'B' ? '输入列 B' : '输出行 C'}</span>
          <MatrixEditor label={name} entries={form[name]} onChange={entries => setForm({ ...form, [name]: entries })} />
        </div>)}
        <label>直通 D<input maxLength={80} value={form.D} onChange={e => setForm({ ...form, D: e.currentTarget.value })} /></label>
      </div>
      <div className="lab-options" aria-label="状态空间模板">{presets.map(p => <button type="button" key={p.label}
        className="chip" onClick={() => setForm(formatSystem(p.system))}>{p.label}</button>)}</div>
      {data && <div className="lab-output">
        <strong>{data.stability}</strong>
        <span>λ = {data.eigenvalues.map(z => formatComplex(z, 5, true)).join('，')}</span>
        <span>rank(Qc) = {data.controlRank}/{n} · {data.controllable ? '完全能控' : '不完全能控'}</span>
        <span>rank(Qo) = {data.observeRank}/{n} · {data.observable ? '完全能观' : '不完全能观'}</span>
      </div>}
    </section>
    {data ? <div className="mode-plot">
      <div className="viewport-toolbar"><SandboxTabs label="状态空间图表" onSubViewSwitch={onSubViewSwitch}
        options={[[ 'phase', n === 3 ? '相轨迹投影' : '相平面' ], ['step', '阶跃响应'], ['ranks', '能控与能观']]} value={view} onChange={setView} /></div>
      <div className="viewport-content">
        {view === 'phase' && (data.phase ? <ModernControlVisualizer view={data.phase} theme={theme} /> :
          <CartesianCanvas theme={theme} aspectEqual directions="all" showSeriesLegend={false} flow={data.projections}
            series={data.projections.map((line, i) => ({ label: '投影轨线 ' + (i + 1), segments: [line] }))}
            xLabel="x₁" yLabel="x₂" annotations={<span className="legend-item">三阶零输入响应 · x₁–x₂ 投影</span>} />)}
        {view === 'step' && <CartesianCanvas theme={theme} xLabel="t (s)" yLabel="y(t)"
          series={[{ label: '单位阶跃输出 y(t)', segments: [data.step] }]} />}
        {view === 'ranks' && <div className="lab-scroll-view"><div className="lab-matrix-results">
          <MatrixCard title="能控矩阵 Qc" subtitle={'秩 ' + data.controlRank} matrix={data.Qc} precision={5} significant />
          <MatrixCard title="能观矩阵 Qo" subtitle={'秩 ' + data.observeRank} matrix={data.Qo} precision={5} significant />
        </div></div>}
      </div>
    </div> : <p className="mode-panel lab-error" role="status">{result.error}</p>}
  </div>
}
