import { useMemo, useState } from 'react'
import { ChartSpline, Library } from 'lucide-react'
import type { Range, Series } from '../../../types'
import { integrate, sampleCartesian } from '../../../engine/mathEval'
import { mathExpressionToTex, parseConstant, parseExpression } from '../../../engine/expressionParser'
import { analyzePoint1D, numericalDerivative1D } from '../../../engine/sandboxEngine'
import { viewportSampleCount } from '../../../engine/curveDomain'
import { useViewportSampling, type PlotWindow } from '../../useViewportSampling'
import { CartesianCanvas } from '../../visualizers/CartesianCanvas'
import { computeRobustBounds } from '../../visualizers/plotHelpers'
import { KatexFormula } from '../KatexFormula'
import { MathKeypad } from './MathKeypad'
import { calculate, RangeFields, parsePlotRange, type LabProps } from './SandboxControls'

const presets = [
  ['幂指函数', 'x^x'], ['高斯函数', 'e^(-x^2)'], ['振荡函数', 'x·sin(1/x)'],
  ['指数分式', '1/(1+e^(1/x))'], ['重要极限', '(1+1/x)^x'], ['对数差', 'ln(1+x)-x'],
  ['绝对值', '|x-1|+|x+1|'],
]
const wholeAxis = { min: -Infinity, max: Infinity }
const initial: Range = [-6, 6]
const format = (v: number) => Number.isNaN(v) ? '未确定' : v === Infinity ? '+∞' : v === -Infinity ? '−∞' : Number(v.toPrecision(8)).toString()

function plotBounds(series: Series[], range: Range) {
  const points = series.flatMap(line => line.segments.flat())
  const y = points.map(p => p.y).sort((a, b) => a - b)
  const trim = Math.floor(y.length * 0.015)
  const central = points.filter(p => p.y >= y[trim] && p.y <= y[y.length - trim - 1])
  return { ...computeRobustBounds(central, { clampY: Infinity }), minX: range[0], maxX: range[1] }
}

export function ExplicitFunctionLab({ theme, pro }: LabProps & { pro: boolean }) {
  const [fText, setF] = useState('sin(x) + x/3')
  const [gText, setG] = useState('x/3')
  const [hText, setH] = useState('')
  const [first, setFirst] = useState(false)
  const [second, setSecond] = useState(false)
  const [tangent, setTangent] = useState(false)
  const [at, setAt] = useState('0')
  const [windowText, setWindowText] = useState<[string, string]>(['-6', '6'])
  const [bounds, setBounds] = useState<[string, string]>(['0', 'π'])
  const parsedWindow = useMemo(() => calculate(() => parsePlotRange(windowText)), [windowText])
  const domain = parsedWindow.ok ? parsedWindow.data : initial
  const plotKey = windowText.join(' / ')
  const { sampledDomain, sampleWindow, onVisibleXRangeChange } = useViewportSampling(plotKey, domain, wholeAxis)
  const parsed = useMemo(() => calculate(() => {
    const fields = [['f(x)', fText], ['g(x)', gText], ...(pro ? [['h(x)', hText]] : [])]
    const previews: string[] = []
    const lines = fields.filter(([label, source]) => label === 'f(x)' || source.trim()).map(([label, source]) => {
      try {
        const fn = parseExpression(source)
        previews.push(label + '=' + mathExpressionToTex(source))
        return { label, fn }
      } catch (error) { throw new Error(label + ' · ' + (error as Error).message) }
    })
    const f = lines[0].fn
    if (first) lines.push({ label: 'f′(x)', fn: x => numericalDerivative1D(f, x, 1) })
    if (pro && second) lines.push({ label: 'f″(x)', fn: x => numericalDerivative1D(f, x, 2) })
    function sample(range: Range, view?: PlotWindow): Series[] {
      const count = viewportSampleCount(range, domain, 601, view?.width, view?.gesture)
      return lines.map(({ label, fn }) => ({ label, segments: sampleCartesian(fn, range, count, [], view) }))
    }
    const series = sample(domain)
    return { f, series, sample, frame: plotBounds(series, domain), previews }
  }), [domain, fText, gText, hText, pro, first, second])
  const point = useMemo(() => pro && parsed.ok ? calculate(() => {
    const x = parseConstant(at)
    return { x, ...analyzePoint1D(parsed.data.f, x, (domain[1] - domain[0]) / 6) }
  }) : null, [parsed, pro, at, domain])
  const plotted = useMemo(() => {
    if (!parsed.ok) return []
    const lines = sampleWindow ? parsed.data.sample(sampledDomain, sampleWindow) : parsed.data.series
    return tangent && point?.ok ? [...lines, point.data.tangent] : lines
  }, [parsed, sampledDomain, sampleWindow, tangent, point])
  const integral = useMemo(() => calculate(() => {
    if (!parsed.ok) return '—'
    const [a, b] = bounds.map(parseConstant)
    const coarse = integrate(parsed.data.f, a, b, 256), fine = integrate(parsed.data.f, a, b, 1024)
    return Number.isFinite(fine) && Math.abs(fine - coarse) <= 0.005 * (1 + Math.abs(fine))
      ? format(fine) : '采样未收敛'
  }), [parsed, bounds])
  const choices = pro ? [...presets, ['分段函数', 'x<0 ? -x : sin(x)']] : presets
  return <div className="sandbox-layout function-layout">
    <section className="mode-panel lab-fields function-editor" aria-label="函数输入">
      <h2 className="sandbox-section-title"><ChartSpline size={16} /> 函数表达式</h2>
      <label>主函数 f(x)<input value={fText} maxLength={512} onChange={e => setF(e.target.value)} spellCheck={false} /></label>
      <label>对比函数 g(x)<input value={gText} maxLength={512} placeholder="可选" onChange={e => setG(e.target.value)} spellCheck={false} /></label>
      {pro && <label>对比函数 h(x)<input value={hText} maxLength={512} placeholder="可选" onChange={e => setH(e.target.value)} spellCheck={false} /></label>}
      <MathKeypad pro={pro} />
    </section>
    <section className="function-figure mode-plot">
      <div className="formula-strip"><span>函数图像</span>{parsed.ok && parsed.data.previews.map(tex => <KatexFormula key={tex} tex={tex} />)}</div>
      {!parsedWindow.ok || !parsed.ok ? <p className="mode-empty lab-error" role="status">{!parsedWindow.ok ? parsedWindow.error : !parsed.ok && parsed.error}</p>
        : <><CartesianCanvas theme={theme} fixedBounds={parsed.data.frame} viewKey={plotKey}
          series={plotted} markers={tangent && point?.ok && Number.isFinite(point.data.value) ? [{ x: point.data.x, y: point.data.value }] : undefined}
          onVisibleXRangeChange={onVisibleXRangeChange} />
          {!plotted.some(s => s.segments.length) && <small className="lab-hint">区间内没有可绘制的实数值</small>}</>}
    </section>
    <section className="mode-panel lab-fields function-settings" aria-label="函数分析设置">
      <div className="function-overlays">
        <label className="lab-checkbox"><input type="checkbox" checked={first} onChange={e => setFirst(e.target.checked)} />一阶导数 f′</label>
        {pro && <><label className="lab-checkbox"><input type="checkbox" checked={second} onChange={e => setSecond(e.target.checked)} />二阶导数 f″</label>
          <label className="lab-checkbox"><input type="checkbox" checked={tangent} onChange={e => setTangent(e.target.checked)} />切线</label></>}
      </div>
      {pro && <label>分析点 x₀<input value={at} maxLength={512} onChange={e => setAt(e.target.value)} /></label>}
      <RangeFields label="绘图区间 x" value={windowText} onChange={setWindowText} />
      <RangeFields label="定积分区间" value={bounds} onChange={setBounds} />
      <output className="lab-output"><span>定积分</span><strong>{integral.ok ? integral.data : integral.error}</strong></output>
      <details className="lab-help"><summary>输入示例</summary>
        <p>可直接输入 2x、sin²(x)、√x、|x|，也可粘贴 LaTeX。ln 表示自然对数，lg 和 log 表示常用对数。</p>
        {pro && <p>分段函数可写成 x&lt;0 ? -x : x²。积分端点和分析点支持 π/2、√2 等常量。</p>}
      </details>
    </section>
    <section className="function-library mode-panel">
      <h2 className="sandbox-section-title"><Library size={16} /> 考研高频模板</h2>
      <div className="lab-options">{choices.map(([label, expression]) => <button type="button" className="chip" key={label}
        title={expression} aria-pressed={fText === expression} onClick={() => setF(expression)}>{label}</button>)}</div>
      {point && (point.ok ? <dl className="point-readings">
        {[
          ['f(x₀)', format(point.data.value)], ['f′(x₀)', format(point.data.firstDerivative)], ['f″(x₀)', format(point.data.secondDerivative)],
          ['左极限', format(point.data.leftLimit)], ['右极限', format(point.data.rightLimit)],
          ['双侧极限', { finite: '有限', jump: '跳跃', divergent: '发散', undetermined: '未确定' }[point.data.limitKind]],
        ].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl> : <p className="lab-error" role="status">{point.error}</p>)}
    </section>
  </div>
}
