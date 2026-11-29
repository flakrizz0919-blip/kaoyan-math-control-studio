import { Activity, useMemo, useState } from 'react'
import type { TransferFunction } from '../../../types'
import { polyAdd, polynomialRoots } from '../../../engine/complex'
import { parseConstant, parseTransferText } from '../../../engine/expressionParser'
import { analyzeSandboxTransfer, sandboxRootLocus } from '../../../engine/sandboxTransfer'
import type { SwitchSubview } from '../../useNavigationMotion'
import { CartesianCanvas } from '../../visualizers/CartesianCanvas'
import { ControlVisualizer } from '../../visualizers/ControlVisualizer'
import { formatNum } from '../MatrixCard'
import { MathKeypad } from './MathKeypad'
import { SandboxTabs } from './SandboxControls'
import { StateSpaceLab } from './StateSpaceLab'
import './algebra.css'

const presets = [
  { label: '欠阻尼二阶', formula: '4/(s^2 + 1.2*s + 4)', delay: '0' },
  { label: '一阶惯性', formula: '1/(s+1)', delay: '0' },
  { label: '超前校正', formula: '(s+2)/(s+5)', delay: '0' },
  { label: '积分环节', formula: '1/s', delay: '0' },
  { label: '三阶开环', formula: '10*(s+2)/(s*(s+1)*(s+5))', delay: '0' },
  { label: '一阶时滞', formula: '1/(s+1)', delay: '0.5' },
  { label: '纯时延', formula: '1', delay: '1' },
]
const quickTabs = [['step', '阶跃'], ['bode', 'Bode'], ['nyquist', 'Nyquist'], ['pz', '零极点'], ['analysis', '劳斯表']] as const
const proTabs = [quickTabs[0], ['impulse', '冲激'], ...quickTabs.slice(1, 4), ['locus', '根轨迹'], quickTabs[4], ['margins', '裕度']] as const
type View = typeof proTabs[number][0]
type Props = { theme: 'dark' | 'light'; pro: boolean; onSubViewSwitch: SwitchSubview }

function polynomialText(coeff: number[]) {
  const terms = coeff.flatMap((c, i) => {
    if (!c) return []
    const power = coeff.length - i - 1
    return [(c < 0 ? '-' : i ? '+' : '') + (power && Math.abs(c) === 1 ? '' : String(Math.abs(c)) + (power ? '*' : '')) +
      (power > 1 ? 's^' + power : power === 1 ? 's' : '')]
  })
  return terms.join('') || '0'
}

function LocusPlot({ tf, theme }: { tf: TransferFunction; theme: Props['theme'] }) {
  const [gain, setGain] = useState(1)
  const result = useMemo(() => {
    try { return { data: sandboxRootLocus(tf) } } catch (err) { return { error: (err as Error).message } }
  }, [tf])
  const data = result.data
  if (!data) return <p className="lab-error" role="status">{result.error}</p>
  const currentPoles = polynomialRoots(polyAdd(data.tf.den, data.tf.num, gain))
  return <div className="plot-stack">
    {data.kind === 'branches'
      ? <ControlVisualizer subView="locus" theme={theme} view={{
          kind: 'rootLocus', ...data.locus, tf: data.tf, gain, currentPoles,
        }} />
      : data.points.length ? <CartesianCanvas theme={theme} aspectEqual xLabel="Re(s)" yLabel="Im(s)" series={[
          { label: '闭环极点轨迹', style: 'points', segments: [data.points] },
        ]} markers={currentPoles.map(z => ({ x: z.re, y: z.im, shape: 'diamond', tone: 'amber' }))} />
      : <p className="mode-empty">该系统在当前增益范围内没有有限闭环极点。</p>}
    <label className="plot-readouts sandbox-locus-gain">增益 K
      <input aria-label="根轨迹增益 K" type="range" min="0" max="60" step="0.1" value={gain} onChange={e => setGain(Number(e.currentTarget.value))} />
      <output>{gain.toFixed(1)}</output>
    </label>
    {!!tf.delay && <p className="lab-hint">时延根轨迹采用一阶 Padé 近似。</p>}
  </div>
}

function TransferLab({ theme, pro, onSubViewSwitch }: Props) {
  const initial = presets[pro ? 4 : 0]
  const [form, setForm] = useState(() => {
    const tf = parseTransferText(initial.formula)
    return { formula: initial.formula, num: tf.num.join(', '), den: tf.den.join(', '), delay: initial.delay }
  })
  const [inputMode, setInputMode] = useState<'formula' | 'coeff'>('formula')
  const [view, setView] = useState<View>('step')
  const result = useMemo(() => {
    try {
      const tf = inputMode === 'formula' ? parseTransferText(form.formula) : parseTransferText(form.num, form.den)
      return { data: analyzeSandboxTransfer({ ...tf, delay: parseConstant(form.delay) }) }
    } catch (err) { return { error: (err as Error).message } }
  }, [form, inputMode])
  const data = result.data
  const switchInput = (next: typeof inputMode) => {
    if (data) {
      const { num, den } = data.tf
      setForm({ ...form, ...(next === 'coeff' ? { num: num.join(', '), den: den.join(', ') } :
        { formula: '(' + polynomialText(num) + ')/(' + polynomialText(den) + ')' }) })
    }
    setInputMode(next)
  }
  const margins = data?.margins
  return <div className="sandbox-layout">
    <section className="mode-panel lab-fields" aria-label="传递函数设置">
      <SandboxTabs label="传递函数输入方式" options={[[ 'formula', '传递函数式' ], ['coeff', pro ? '分子与分母' : '降幂系数']]}
        value={inputMode} onChange={switchInput} onSubViewSwitch={onSubViewSwitch} />
      {inputMode === 'formula' ? <label>传递函数 G(s)<input spellCheck={false} maxLength={512} value={form.formula}
        onChange={e => setForm({ ...form, formula: e.currentTarget.value })} /></label> : <>
        <label>分子 N(s)<input spellCheck={false} maxLength={512} value={form.num} onChange={e => setForm({ ...form, num: e.currentTarget.value })} /></label>
        <label>分母 D(s)<input spellCheck={false} maxLength={512} value={form.den} onChange={e => setForm({ ...form, den: e.currentTarget.value })} /></label>
        <p className="lab-hint">可输入 s 的多项式或降幂系数，如 s²+3s+2 或 1, 3, 2。</p>
      </>}
      <MathKeypad transfer pro={pro} />
      {pro && <label>时延 τ（秒）<input maxLength={80} value={form.delay} onChange={e => setForm({ ...form, delay: e.currentTarget.value })} /></label>}
      <div className="lab-options" aria-label="传递函数模板">{(pro ? presets : presets.slice(0, 4)).map(preset => <button
        className="chip" key={preset.label} type="button" onClick={() => {
          const p = parseTransferText(preset.formula)
          setForm({ formula: preset.formula, num: p.num.join(', '), den: p.den.join(', '), delay: preset.delay })
        }}>{preset.label}</button>)}</div>
      {margins && <div className="lab-output">
        <span>单位负反馈裕度</span>
        <strong>增益　{margins.gainMarginDb === null ? '无穿越' : formatNum(margins.gainMarginDb, 2) + ' dB'}</strong>
        <strong>相位　{margins.phaseMarginDeg === null ? '无穿越' : formatNum(margins.phaseMarginDeg, 2) + '°'}</strong>
        <span>扫描频段 {margins.band.map(v => Number(v.toPrecision(3))).join(' – ')} rad/s</span>
      </div>}
    </section>
    {data ? <div className="mode-plot">
      <div className="viewport-toolbar"><SandboxTabs label="传递函数图表" options={pro ? proTabs : quickTabs} value={view}
        onChange={setView} onSubViewSwitch={onSubViewSwitch} /></div>
      <div className="viewport-content">
        {view === 'locus' ? <LocusPlot tf={data.tf} theme={theme} /> : view === 'margins' && margins ?
          <div className="lab-scroll-view"><table className="data-table">
            <thead><tr><th>穿越类型</th><th>ω (rad/s)</th><th>裕度</th></tr></thead>
            <tbody>{margins.gainCrossings.map(v => <tr key={'g' + v.omega}><td>增益穿越</td><td>{formatNum(v.omega, 4)}</td><td>{formatNum(v.margin, 3)}°</td></tr>)}
            {margins.phaseCrossings.map(v => <tr key={'p' + v.omega}><td>相位穿越</td><td>{formatNum(v.omega, 4)}</td><td>{formatNum(v.margin, 3)} dB</td></tr>)}
            {!(margins.phaseCrossings.length + margins.gainCrossings.length) && <tr><td colSpan={3}>扫描频段内无穿越点</td></tr>}</tbody>
          </table></div> : <ControlVisualizer view={data} subView={view} theme={theme} />}
      </div>
    </div> : <p className="mode-panel lab-error" role="status">{result.error}</p>}
  </div>
}

export function ControlSandboxLab(props: Props) {
  const [kind, setKind] = useState<'transfer' | 'state'>('transfer')
  const [visitedState, setVisitedState] = useState(false)
  return <>
    {props.pro && <div className="sandbox-control-subtabs"><SandboxTabs label="控制系统模型" options={[
      ['transfer', '传递函数 Pro'], ['state', '状态空间 (A,B,C,D)'],
    ]} value={kind} onChange={id => { setVisitedState(true); setKind(id) }} onSubViewSwitch={props.onSubViewSwitch} /></div>}
    <Activity mode={kind === 'state' ? 'hidden' : 'visible'}><TransferLab {...props} /></Activity>
    {visitedState && <Activity mode={kind === 'state' ? 'visible' : 'hidden'}><StateSpaceLab {...props} /></Activity>}
  </>
}
