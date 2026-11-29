import { Activity, useMemo, useState } from 'react'
import { Library } from 'lucide-react'
import { mathExpressionToTex, parseImplicitExpression, parseMathExpression } from '../../../engine/expressionParser'
import { sampleParametric, samplePolar } from '../../../engine/mathEval'
import { sampleImplicitSandbox } from '../../../engine/sandboxEngine'
import { viewportSampleCount } from '../../../engine/curveDomain'
import type { Range, Series } from '../../../types'
import { useViewportSampling, type PlotWindow } from '../../useViewportSampling'
import { CartesianCanvas } from '../../visualizers/CartesianCanvas'
import { computeRobustBounds } from '../../visualizers/plotHelpers'
import { KatexFormula } from '../KatexFormula'
import { ExplicitFunctionLab } from './ExplicitFunctionLab'
import { MathKeypad } from './MathKeypad'
import { calculate, RangeFields, parsePlotRange, SandboxTabs, type LabProps } from './SandboxControls'

const tabs = [['explicit', '显函数与分段'], ['parametric', '参数方程'], ['polar', '极坐标'], ['implicit', '隐函数 F(x,y)=0']] as const
type CurveKind = typeof tabs[number][0]
interface CurvePreset {
  name: string
  expr: string
  y?: string
  range: [string, string]
  yRange?: [string, string]
}
const presets: Record<Exclude<CurveKind, 'explicit'>, CurvePreset[]> = {
  parametric: [
    { name: '摆线', expr: 't-sin(t)', y: '1-cos(t)', range: ['-2π', '2π'] },
    { name: '星形线', expr: 'cos^3(t)', y: 'sin^3(t)', range: ['0', '2π'] },
    { name: '椭圆', expr: '2cos(t)', y: 'sin(t)', range: ['0', '2π'] },
  ],
  polar: [
    { name: '玫瑰线', expr: '2cos(3θ)', range: ['0', '2π'] },
    { name: '心形线', expr: '1+cos(θ)', range: ['0', '2π'] },
    { name: '阿基米德螺线', expr: 'θ/4', range: ['0', '4π'] },
  ],
  implicit: [
    { name: '笛卡尔叶形线', expr: 'x^3+y^3=3*x*y', range: ['-3', '3'], yRange: ['-3', '3'] },
    { name: '心形曲线', expr: '(x^2+y^2-1)^3=x^2*y^3', range: ['-1.6', '1.6'], yRange: ['-1.4', '1.6'] },
    { name: '卡西尼卵形线', expr: '((x-1)^2+y^2)*((x+1)^2+y^2)=1.1^4', range: ['-2', '2'], yRange: ['-1.6', '1.6'] },
    { name: '双曲线', expr: 'x^2-y^2=1', range: ['-3', '3'], yRange: ['-3', '3'] },
  ],
}

const fallback: Range = [-3, 3]

function CurveLab({ kind, theme }: { kind: Exclude<CurveKind, 'explicit'> } & Pick<LabProps, 'theme'>) {
  const [input, setInput] = useState<CurvePreset>(presets[kind][0])
  const implicit = kind === 'implicit', polar = kind === 'polar'
  const parsedRange = useMemo(() => calculate(() => parsePlotRange(input.range)), [input.range])
  const range = parsedRange.ok ? parsedRange.data : fallback
  const key = [kind, ...range, ...(input.yRange ?? []), input.name].join('/')
  const { sampleWindow, onVisibleXRangeChange } = useViewportSampling(key, range, undefined, true)
  const result = useMemo(() => calculate(() => {
    if (!parsedRange.ok) throw Error(parsedRange.error)
    if (implicit) {
      const f = parseImplicitExpression(input.expr)
      const yr = parsePlotRange(input.yRange!)
      const sample = (window?: PlotWindow) => [sampleImplicitSandbox(f, window?.visibleX ?? range, window?.yBounds ?? yr)]
      const frame = { minX: range[0], maxX: range[1], minY: yr[0], maxY: yr[1] }
      return { sample, frame, tex: null }
    }
    const variable = polar ? 'theta' : 't'
    const scope = { [variable]: 0 }
    const first = parseMathExpression(input.expr, [variable])
    const second = polar ? null : parseMathExpression(input.y ?? '', ['t'])
    const path = (t: number) => {
      scope.t = t
      return { x: first(scope), y: second!(scope) }
    }
    const radius = (theta: number) => { scope.theta = theta; return first(scope) }
    const sample = (window?: PlotWindow): Series[] => {
      const count = viewportSampleCount(range, range, 801, window?.width, window?.gesture)
      const segments = polar ? samplePolar(radius, range, count, [], window) : sampleParametric(path, range, count, [], window)
      return [{ label: polar ? 'r(θ)' : '(x(t), y(t))', segments }]
    }
    const frame = computeRobustBounds(sample()[0].segments.flat(), { clampY: Infinity })
    const tex = polar ? 'r=' + mathExpressionToTex(input.expr, [variable])
      : 'x=' + mathExpressionToTex(input.expr, ['t']) + ',\\quad y=' + mathExpressionToTex(input.y!, ['t'])
    return { sample, frame, tex }
  }), [implicit, polar, input, parsedRange, range])
  const series = useMemo(() => result.ok ? result.data.sample(sampleWindow) : [], [result, sampleWindow])
  const title = implicit ? '隐函数曲线' : polar ? '极坐标曲线' : '参数曲线'
  return <div className="sandbox-layout">
    <section className="mode-panel lab-fields">
      <label>{implicit ? '方程 F(x,y) = 0 或左式 = 右式' : polar ? '极径 r(θ)' : '横坐标 x(t)'}
        <input value={input.expr} maxLength={512} onChange={e => setInput({ ...input, expr: e.target.value })} /></label>
      {kind === 'parametric' && <label>纵坐标 y(t)<input maxLength={512} value={input.y}
        onChange={e => setInput({ ...input, y: e.target.value })} /></label>}
      <MathKeypad pro />
      <RangeFields label={implicit ? '横坐标 x' : polar ? '极角 θ' : '参数 t'} value={input.range}
        onChange={range => setInput({ ...input, range })} />
      {implicit && <RangeFields label="纵坐标 y" value={input.yRange!} onChange={yRange => setInput({ ...input, yRange })} />}
      <h2 className="sandbox-section-title"><Library size={16} /> 经典曲线</h2>
      <div className="lab-options">{presets[kind].map(preset => <button type="button" className="chip" key={preset.name}
        onClick={() => setInput(preset)}>{preset.name}</button>)}</div>
    </section>
    <section className="mode-plot"><div className="formula-strip"><span>{title}</span>
      {result.ok && (result.data.tex ? <KatexFormula tex={result.data.tex} /> : <code>{input.expr}</code>)}</div>
      {result.ok ? <><CartesianCanvas series={series} theme={theme} fixedBounds={result.data.frame} aspectEqual
        polarGuides={polar} onVisibleXRangeChange={onVisibleXRangeChange} viewKey={key} />
        {!series.some(line => line.segments.length) && <p className="lab-hint">当前区间内没有可绘制的实数曲线</p>}</>
        : <p className="mode-empty lab-error" role="status">{result.error}</p>}
    </section>
  </div>
}

export function ProCalculusLab(props: LabProps) {
  const [kind, setKind] = useState<CurveKind>('explicit')
  const [visited, setVisited] = useState<CurveKind[]>(['explicit'])
  return <section className="sandbox-tool">
    <SandboxTabs options={tabs} label="曲线类型" value={kind} onSubViewSwitch={props.onSubViewSwitch} onChange={id => {
      if (!visited.includes(id)) setVisited([...visited, id])
      setKind(id)
    }} />
    {visited.map(id => <Activity key={id} mode={kind === id ? 'visible' : 'hidden'}>
      {id === 'explicit' ? <ExplicitFunctionLab {...props} pro /> : <CurveLab kind={id} theme={props.theme} />}
    </Activity>)}
  </section>
}
