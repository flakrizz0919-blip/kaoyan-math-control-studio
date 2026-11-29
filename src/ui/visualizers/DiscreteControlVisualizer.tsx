import { Fragment } from 'react'
import type { ComputedView } from '../../engine'
import { CartesianCanvas, type PlotMarker } from './CartesianCanvas'
import { formatNum } from '../components/MatrixCard'
import { formatComplex } from './plotHelpers'

type DiscreteView = Extract<ComputedView, { kind: 'szMap' | 'zoh' | 'jury' }>

export function DiscreteControlVisualizer({ view, theme, quiz }: {
  view: DiscreteView
  theme: 'dark' | 'light'
  quiz: boolean
}) {
  if (view.kind === 'szMap') {
    const markers = (p: { x: number; y: number }): PlotMarker[] => [
      { ...p, tone: 'amber', shape: 'cross', emphasis: true },
      { x: p.x, y: -p.y, tone: 'amber', shape: 'cross', emphasis: true },
    ]
    return (
      <div className="dual-split">
        <section className="quad-cell">
          <div className="quad-cell-header">连续 s 平面</div>
          <CartesianCanvas series={view.sPlane} markers={markers(view.sPole)} theme={theme}
            xLabel="Re s" yLabel="Im s" aspectEqual compact />
        </section>
        <section className="quad-cell">
          <div className="quad-cell-header">离散 z 平面 · |z| = 1</div>
          <CartesianCanvas series={view.zPlane} markers={markers(view.zPole)} theme={theme}
            xLabel="Re z" yLabel="Im z" aspectEqual unitCircle compact />
        </section>
      </div>
    )
  }
  if (view.kind === 'zoh') {
    const status = view.radius < 1 - 1e-9 ? '稳定' : view.radius > 1 + 1e-9 ? '不稳定' : '临界'
    return (
      <div className="plot-stack">
        <CartesianCanvas series={view.series} theme={theme} xLabel="t (s)" yLabel="y" />
        <div className="plot-readouts">
          <span>离散闭环 <b>{status}</b></span>
          <span>谱半径 <b>{formatNum(view.radius, 4)}</b></span>
          {view.overshoot !== null && <span>采样超调 <b>{formatNum(view.overshoot, 2)}%</b></span>}
        </div>
      </div>
    )
  }
  const markers: PlotMarker[] = view.roots.map(z => {
    const radius = Math.hypot(z.re, z.im)
    return { x: z.re, y: z.im, shape: 'cross', tone: radius > 1 + 1e-8 ? 'danger' : radius < 1 - 1e-8 ? 'green' : 'amber', emphasis: true }
  })
  const rootPlot = <CartesianCanvas series={[]} markers={markers} theme={theme} xLabel="Re z" yLabel="Im z"
    unitCircle aspectEqual compact />
  if (quiz) return rootPlot
  const columns = view.rows[0].forward.length
  return (
    <div className="dual-split">
      <section className="quad-cell">
        <div className="quad-cell-header">离散根与单位圆</div>
        {rootPlot}
        <div className="plot-readouts">根 {view.roots.map(z => formatComplex(z, 3)).join('，')}</div>
      </section>
      <section className="quad-cell discrete-jury-table">
        <div className="quad-cell-header">朱利表 · {view.stable ? '严格稳定' : '未通过严格稳定判据'}</div>
        <ul className="jury-checks">
          {view.checks.map(check => (
            <li key={check.label} data-pass={check.pass}>
              {check.label}　{formatNum(check.left, 5)} {check.relation} {formatNum(check.right, 5)}　{check.pass ? '通过' : '未通过'}
            </li>
          ))}
        </ul>
        <table className="data-table">
          <thead><tr><th scope="col">行</th>
            {Array.from({ length: columns }, (_, i) => <th key={i} scope="col">{i + 1}</th>)}
            <th scope="col">|末项| &lt; |首项|</th>
          </tr></thead>
          <tbody>
            {view.rows.map(row => (
              <Fragment key={row.order}>
                <tr>
                  <th scope="row">{row.order} 阶</th>
                  {row.forward.map((value, i) => <td key={i}>{formatNum(value, 5)}</td>)}
                  <td colSpan={columns - row.forward.length + 1} data-pass={row.pass}>{row.pass ? '通过' : '未通过'}</td>
                </tr>
                <tr>
                  <th scope="row">逆序</th>
                  {row.reverse.map((value, i) => <td key={i}>{formatNum(value, 5)}</td>)}
                  <td colSpan={columns - row.reverse.length + 1}></td>
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
