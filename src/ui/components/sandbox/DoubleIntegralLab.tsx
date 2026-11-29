import { useMemo, useState } from 'react'
import { Layers3, Library } from 'lucide-react'
import { mathExpressionToTex, parseExpression2D, parseMathExpression } from '../../../engine/expressionParser'
import { evaluateDoubleIntegral, type IntegralMode } from '../../../engine/sandboxEngine'
import { CartesianCanvas, type PlotUnderlay } from '../../visualizers/CartesianCanvas'
import { Surface3DCanvas } from '../../visualizers/Surface3DCanvas'
import { computeRobustBounds } from '../../visualizers/plotHelpers'
import { KatexFormula } from '../KatexFormula'
import { MathKeypad } from './MathKeypad'
import { calculate, parsePlotRange, RangeFields, SandboxTabs, type LabProps } from './SandboxControls'

interface IntegralForm {
  mode: IntegralMode
  kind: 'cartesian' | 'polar'
  integrand: string
  alternateIntegrand?: string
  outer: [string, string]
  lower: string
  upper: string
}
const presets: { name: string; form: IntegralForm }[] = [
  { name: '单位圆 · 高斯曲面', form: { mode: 'polar', kind: 'cartesian', integrand: 'exp(-(x^2+y^2))', outer: ['0', '2π'], lower: '0', upper: '1' } },
  { name: '抛物线与直线', form: { mode: 'cartesian-x', kind: 'cartesian', integrand: 'x+y', outer: ['0', '1'], lower: 'x^2', upper: 'x' } },
  { name: '三角形区域', form: { mode: 'cartesian-x', kind: 'cartesian', integrand: 'xy', outer: ['0', '1'], lower: '0', upper: '1-x' } },
  { name: '偏心圆', form: { mode: 'polar', kind: 'polar', integrand: '1', outer: ['-π/2', 'π/2'], lower: '0', upper: '2cos(θ)' } },
  { name: '扇环', form: { mode: 'polar', kind: 'polar', integrand: 'r', outer: ['0', 'π/2'], lower: '1', upper: '2' } },
  { name: '马鞍面矩形域', form: { mode: 'cartesian-y', kind: 'cartesian', integrand: 'x^2-y^2+2', outer: ['-1', '1'], lower: '-1', upper: '1' } },
]
const coordinateTabs = [['cartesian-x', '直角 X-型'], ['cartesian-y', '直角 Y-型'], ['polar', '极坐标']] as const
const visualTabs = [['surface', '3D 曲面'], ['domain', '2D 积分区域 D']] as const

export function DoubleIntegralLab({ theme, onSubViewSwitch }: LabProps) {
  const [mode, setMode] = useState<IntegralMode>('polar')
  const [forms, setForms] = useState({ polar: presets[0].form, 'cartesian-x': presets[1].form, 'cartesian-y': presets[5].form })
  const form = forms[mode]
  const setForm = (next: IntegralForm) => {
    setForms({ ...forms, [next.mode]: next })
    setMode(next.mode)
  }
  const [view, setView] = useState<'surface' | 'domain'>('surface')
  const polar = form.mode === 'polar'
  const outerVar = polar ? 'θ' : form.mode === 'cartesian-x' ? 'x' : 'y'
  const innerVar = polar ? 'r' : form.mode === 'cartesian-x' ? 'y' : 'x'
  const result = useMemo(() => calculate(() => {
    const variable = polar ? 'theta' : outerVar
    const lower = parseMathExpression(form.lower, [variable]), upper = parseMathExpression(form.upper, [variable])
    let integrand: (a: number, b: number) => number
    if (polar && form.kind === 'polar') {
      const fn = parseMathExpression(form.integrand, ['r', 'theta'])
      integrand = (r, theta) => fn({ r, theta })
    } else integrand = parseExpression2D(form.integrand)
    const data = evaluateDoubleIntegral({ mode: form.mode, outer: parsePlotRange(form.outer), integrandKind: form.kind,
      integrand, lower: a => lower({ [variable]: a }), upper: a => upper({ [variable]: a }),
      boundaryLabels: [innerVar + ' = ' + form.lower, innerVar + ' = ' + form.upper] })
    const polarFunction = polar && form.kind === 'polar'
    const tex = '\\iint_D ' + mathExpressionToTex(form.integrand, polarFunction ? ['r', 'theta'] : ['x', 'y'])
      + (polarFunction ? '\\,r\\,\\mathrm{d}r\\,\\mathrm{d}\\theta' : '\\,\\mathrm{d}\\sigma')
    const [a, b] = form.outer.map(text => mathExpressionToTex(text, []))
    const boundsTex = a + '\\le ' + (polar ? '\\theta ' : outerVar) + '\\le ' + b + ',\\quad '
      + mathExpressionToTex(form.lower, [variable]) + '\\le ' + innerVar + '\\le ' + mathExpressionToTex(form.upper, [variable])
    return { ...data, tex, boundsTex, frame: computeRobustBounds(data.outline, { clampY: Infinity, minSpan: 0.01 }) }
  }), [form, polar, outerVar, innerVar])

  const shade = useMemo<PlotUnderlay | undefined>(() => {
    if (!result.ok) return undefined
    const { outline, hatching } = result.data
    return (ctx, tf, colors) => {
      ctx.save()
      ctx.fillStyle = colors.accent
      ctx.globalAlpha = 0.12
      ctx.beginPath()
      outline.forEach((p, i) => i ? ctx.lineTo(tf.toPxX(p.x), tf.toPxY(p.y)) : ctx.moveTo(tf.toPxX(p.x), tf.toPxY(p.y)))
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = colors.accent
      ctx.lineWidth = 1
      ctx.globalAlpha = 0.32
      ctx.beginPath()
      for (const [a, b] of hatching.segments) {
        ctx.moveTo(tf.toPxX(a.x), tf.toPxY(a.y))
        ctx.lineTo(tf.toPxX(b.x), tf.toPxY(b.y))
      }
      ctx.stroke()
      ctx.restore()
    }
  }, [result])
  return <div className="sandbox-layout">
    <section className="mode-panel lab-fields" aria-label="二重积分设置">
      <h2 className="sandbox-section-title"><Layers3 size={16} /> 积分域与边界</h2>
      <SandboxTabs options={coordinateTabs} value={form.mode} onChange={setMode} onSubViewSwitch={onSubViewSwitch} label="积分坐标系" />
      {polar && <label>被积函数坐标<select value={form.kind} onChange={e => setForm({ ...form,
        kind: e.target.value as IntegralForm['kind'], alternateIntegrand: form.integrand,
        integrand: form.alternateIntegrand ?? (e.target.value === 'polar' ? 'exp(-r^2)' : 'exp(-(x^2+y^2))') })}>
        <option value="cartesian">直角坐标 f(x, y)</option><option value="polar">极坐标 g(r, θ)</option>
      </select></label>}
      <label>被积函数 {polar && form.kind === 'polar' ? 'g(r, θ)' : 'f(x, y)'}
        <input value={form.integrand} onChange={e => setForm({ ...form, integrand: e.target.value })} maxLength={512} spellCheck={false} />
      </label>
      {polar && <p className="lab-hint">面积元 r dr dθ，计算时自动乘以 r。</p>}
      <RangeFields label={'外层区间 ' + outerVar} value={form.outer} onChange={outer => setForm({ ...form, outer })} />
      <div className="lab-field-pair">{(['lower', 'upper'] as const).map((bound, i) =>
        <label key={bound}>{innerVar}{i ? '₂' : '₁'}({outerVar}) · {i ? '上界' : '下界'}
          <input value={form[bound]} onChange={e => setForm({ ...form, [bound]: e.target.value })} maxLength={512} spellCheck={false} />
        </label>)}</div>
      <MathKeypad pro />
      <h2 className="sandbox-section-title"><Library size={16} /> 考研二重积分模板</h2>
      <div className="lab-options">{presets.map(p =>
        <button type="button" key={p.name} className="chip" aria-pressed={form === p.form} onClick={() => setForm(p.form)}>{p.name}</button>)}</div>
    </section>
    <section className="lab-results" aria-label="二重积分结果">
      <div className="mode-plot">
        {result.ok && <div className="formula-strip"><span>二重积分</span><KatexFormula tex={result.data.tex} /></div>}
        <div className="viewport-toolbar"><SandboxTabs options={visualTabs} value={view} onChange={setView}
          onSubViewSwitch={onSubViewSwitch} label="积分视图" /></div>
        {result.ok ? <div className="viewport-content">{view === 'surface'
          ? <Surface3DCanvas surfaces={result.data.surfaceView.surfaces} theme={theme} />
          : <CartesianCanvas series={result.data.boundarySeries} underlay={shade} fixedBounds={result.data.frame} aspectEqual theme={theme}
            viewKey={form.mode + form.outer.join() + form.upper + form.lower} />}</div>
          : <p className="mode-empty lab-error" role="status">{result.error}</p>}
      </div>
      {result.ok && <div className="mode-panel">
        <div className="formula-strip"><span>区域 D</span><KatexFormula tex={result.data.boundsTex} /></div>
        <dl className="point-readings">
          <div><dt>二重积分值</dt><dd>{Number(result.data.value.toPrecision(10))}</dd></div>
          <div><dt>{result.data.multipleTurns ? '面积（计重数）' : '区域面积'}</dt><dd>{Number(result.data.area.toPrecision(10))}</dd></div>
          <div><dt>估计绝对误差</dt><dd>{result.data.estimatedError.toExponential(2)}</dd></div>
        </dl>
        {result.data.multipleTurns && <p className="lab-hint">极角跨越多周，重叠区域按经过次数计入积分和面积。</p>}
        {!result.data.reliable && <p className="lab-error" role="status">两级求积结果仍有差异，可缩小区域或分域积分。</p>}
      </div>}
    </section>
  </div>
}
