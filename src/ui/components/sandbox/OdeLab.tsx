import { useMemo, useState } from 'react'
import { Activity, Library, Plus, X } from 'lucide-react'
import type { Range } from '../../../types'
import { mathExpressionToTex, parseConstant, parseExpression2D, parseExpression3D } from '../../../engine/expressionParser'
import { slopeField, solveFirstOrderOde, solveSecondOrderOde } from '../../../engine/sandboxEngine'
import type { PlotWindow } from '../../useViewportSampling'
import { CartesianCanvas, type PlotUnderlay } from '../../visualizers/CartesianCanvas'
import { KatexFormula } from '../KatexFormula'
import { calculate, parsePlotRange, RangeFields, SandboxTabs, type LabProps } from './SandboxControls'
import { MathKeypad } from './MathKeypad'

type Order = 'first' | 'second'
type Bounds = [string, string]
interface Initial { x: string; y: string; v: string }
interface OdeForm { formula: string; initial: Initial[]; x: Bounds; y: Bounds }
const presets: { name: string; order: Order; form: OdeForm }[] = [
  { name: '一阶线性', order: 'first', form: { formula: '-y+sin(x)', initial: [
    { x: '0', y: '1', v: '0' }, { x: '0', y: '0', v: '0' }, { x: '0', y: '-1', v: '0' }], x: ['-2', '5'], y: ['-3', '3'] } },
  { name: '逻辑斯蒂', order: 'first', form: { formula: 'y*(1-y)', initial: [
    { x: '0', y: '0.1', v: '0' }, { x: '0', y: '0.5', v: '0' }, { x: '0', y: '0.9', v: '0' }], x: ['-4', '5'], y: ['-0.4', '1.6'] } },
  { name: '伯努利', order: 'first', form: { formula: 'y-y^2', initial: [{ x: '0', y: '2', v: '0' }], x: ['-1', '4'], y: ['-1', '4'] } },
  { name: '齐次方程', order: 'first', form: { formula: '(x+y)/x', initial: [{ x: '1', y: '1', v: '0' }], x: ['0.05', '4'], y: ['-1', '8'] } },
  { name: '二阶阻尼振动', order: 'second', form: { formula: "-0.4*y'-4*y", initial: [{ x: '0', y: '1', v: '0' }], x: ['0', '12'], y: ['-2', '2'] } },
  { name: '二阶强迫振动', order: 'second', form: { formula: "-0.2*y'-y+cos(x)", initial: [{ x: '0', y: '0', v: '0' }], x: ['0', '24'], y: ['-4', '4'] } },
  { name: '非线性单摆', order: 'second', form: { formula: "-sin(y)-0.15*y'", initial: [{ x: '0', y: '2.4', v: '0' }], x: ['0', '18'], y: ['-3', '3'] } },
  { name: '范德波尔振子', order: 'second', form: { formula: "1.2*(1-y^2)*y'-y", initial: [{ x: '0', y: '0.3', v: '0' }], x: ['0', '20'], y: ['-4', '4'] } },
]
const orderTabs = [['first', '一阶方程'], ['second', '二阶方程']] as const
const viewTabs = [['time', '时域曲线'], ['phase', '相平面 (y, y′)']] as const
const fmt = (v: number) => Number(v.toPrecision(7)).toString()

function DirectionPlot({ theme, result, rhs, xs, ys }: Pick<LabProps, 'theme'> & {
  result: ReturnType<typeof solveFirstOrderOde>; rhs: (x: number, y: number) => number; xs: Range; ys: Range
}) {
  const [camera, setCamera] = useState<PlotWindow | null>(null)
  const underlay = useMemo<PlotUnderlay>(() => {
    const field = camera ? slopeField(rhs, camera.visibleX, camera.yBounds) : result.slopeField
    return (ctx, tf, colors) => {
      ctx.save()
      ctx.strokeStyle = colors.label
      ctx.lineWidth = 1.15
      ctx.globalAlpha = 0.55
      ctx.beginPath()
      for (const [a, b] of field.segments) {
        ctx.moveTo(tf.toPxX(a.x), tf.toPxY(a.y))
        ctx.lineTo(tf.toPxX(b.x), tf.toPxY(b.y))
      }
      ctx.stroke()
      ctx.restore()
    }
  }, [camera, rhs, result])
  return <CartesianCanvas series={result.solutionSeries} markers={result.initialMarkers} theme={theme}
    fixedBounds={{ minX: xs[0], maxX: xs[1], minY: ys[0], maxY: ys[1] }} underlay={underlay}
    onVisibleXRangeChange={setCamera} viewKey={xs.join() + '/' + ys.join()} />
}

export function OdeLab({ theme, onSubViewSwitch }: LabProps) {
  const [order, setOrder] = useState<Order>('first')
  const [forms, setForms] = useState({ first: presets[0].form, second: presets[4].form })
  const [view, setView] = useState<'time' | 'phase'>('time')
  const form = forms[order], first = order === 'first'
  const setForm = (next: OdeForm) => setForms({ ...forms, [order]: next })
  const result = useMemo(() => calculate(() => {
    const xs = parsePlotRange(form.x)
    const initial = form.initial.map(p => ({ x: parseConstant(p.x), y: parseConstant(p.y), v: first ? 0 : parseConstant(p.v) }))
    if (first) {
      const rhs = parseExpression2D(form.formula), ys = parsePlotRange(form.y)
      const data = solveFirstOrderOde(rhs, initial, xs, ys)
      const tex = "y'=" + mathExpressionToTex(form.formula, ['x', 'y'])
      return { order: 'first' as const, data, samples: data.samples, rhs, xs, ys, tex }
    }
    const data = solveSecondOrderOde(parseExpression3D(form.formula), initial[0], xs)
    const tex = "y''=" + mathExpressionToTex(form.formula, ['x', 'y', 'yp', 'z'])
    return { order: 'second' as const, data, samples: [data.samples], xs, tex }
  }), [form, first])
  const changeInitial = (index: number, key: keyof Initial, value: string) =>
    setForm({ ...form, initial: form.initial.map((p, i) => i === index ? { ...p, [key]: value } : p) })

  return <div className="sandbox-layout">
    <section className="mode-panel lab-fields" aria-label="微分方程设置">
      <h2 className="sandbox-section-title"><Activity size={16} /> 方程与初值</h2>
      <SandboxTabs options={orderTabs} value={order} onChange={setOrder} onSubViewSwitch={onSubViewSwitch} label="微分方程阶数" />
      <label>{first ? '一阶 y′ = f(x, y)' : '二阶 y″ = f(x, y, y′)'}
        <input maxLength={512} spellCheck={false} value={form.formula} onChange={e => setForm({ ...form, formula: e.target.value })} />
      </label>
      <MathKeypad pro />
      <RangeFields label="求解区间 x" value={form.x} onChange={x => setForm({ ...form, x })} />
      {first && <RangeFields label="方向场区间 y" value={form.y} onChange={y => setForm({ ...form, y })} />}
      {form.initial.map((p, i) => <fieldset className="range-fields" key={i}>
        <legend>初值{first ? ' ' + (i + 1) : ''}</legend>
        <div className="lab-field-pair">
          {(first ? ['x', 'y'] as const : ['x', 'y', 'v'] as const).map(key => <label key={key}>
            {key === 'v' ? 'y′₀' : key + '₀'}<input aria-label={'初值 ' + (i + 1) + ' ' + (key === 'v' ? 'y′₀' : key + '₀')}
              value={p[key]} maxLength={80} onChange={e => changeInitial(i, key, e.target.value)} />
          </label>)}
        </div>
        {first && form.initial.length > 1 && <button className="chip" type="button" aria-label={'移除初值 ' + (i + 1)}
          onClick={() => setForm({ ...form, initial: form.initial.filter((_, j) => i !== j) })}><X size={12} /> 移除</button>}
      </fieldset>)}
      {first && form.initial.length < 4 && <div className="lab-options"><button type="button" className="chip" onClick={() =>
        setForm({ ...form, initial: [...form.initial, { ...form.initial[0], y: String(form.initial.length + 1) }] })}><Plus size={13} /> 添加初值</button></div>}
      <h2 className="sandbox-section-title"><Library size={16} /> 考研方程模板</h2>
      <div className="lab-options">{presets.filter(p => p.order === order).map(p =>
        <button type="button" className="chip" key={p.name} aria-pressed={form === p.form} onClick={() => setForm(p.form)}>{p.name}</button>)}</div>
    </section>
    <section className="lab-results" aria-label="微分方程结果">
      <div className="mode-plot">
        <div className="formula-strip"><span>{first ? '方向场与积分曲线' : '二阶微分方程'}</span>
          {result.ok && <KatexFormula tex={result.data.tex} />}</div>
        {!first && <div className="viewport-toolbar"><SandboxTabs options={viewTabs} value={view} onChange={setView}
            onSubViewSwitch={onSubViewSwitch} label="二阶方程视图" /></div>}
        {!result.ok ? <p className="mode-empty lab-error" role="status">{result.error}</p>
          : result.data.order === 'first'
            ? <DirectionPlot theme={theme} rhs={result.data.rhs} xs={result.data.xs} ys={result.data.ys} result={result.data.data} />
            : view === 'phase'
              ? <CartesianCanvas theme={theme} series={result.data.data.phaseSeries} markers={[result.data.data.initialMarker]}
                xLabel="y" yLabel="y′" directions="primary" aspectEqual />
              : <CartesianCanvas theme={theme} series={result.data.data.timeSeries} initialXRange={result.data.xs} yLabel="y, y′" />}
      </div>
      {result.ok && <>
        {!result.data.data.complete && <p className="mode-panel lab-hint" role="status">部分积分曲线遇到奇点、数值发散或步长极限，已在最后一个可靠样本处停止。</p>}
        <details className="mode-panel lab-help"><summary>关键采样值</summary>
          {result.data.samples.map((rows, i) => <table key={i} className="data-table">
            <caption>{first ? '初值 ' + (i + 1) : '初值解'}</caption>
            <thead><tr><th>x</th><th>y(x)</th>{!first && <th>y′(x)</th>}</tr></thead>
            <tbody>{rows.map(row => <tr key={row.x}><td>{fmt(row.x)}</td><td>{fmt(row.y)}</td>{!first && <td>{fmt(row.v)}</td>}</tr>)}</tbody>
          </table>)}
        </details>
      </>}
    </section>
  </div>
}
