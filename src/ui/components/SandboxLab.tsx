import { useMemo, useState, type CSSProperties } from 'react'
import type { Range, Series, TransferFunction } from '../../types'
import {
  adjugate, cabs, determinant, determinantExact, eigen2, identity, integrate, inverse, matrix,
  parseExpression, polynomialRoots, polyTrim, routhTable, rref, sampleCartesian, stabilityMargins,
  transferViews, vandermonde,
} from '../../engine'
import { transformationLab } from '../../engine/algebraLab'
import { viewportSampleCount } from '../../engine/curveDomain'
import { useViewportSampling, type PlotWindow } from '../useViewportSampling'
import { useActiveIndicator } from '../useActiveIndicator'
import type { SwitchSubview } from '../useNavigationMotion'
import { CartesianCanvas } from '../visualizers/CartesianCanvas'
import { ControlVisualizer } from '../visualizers/ControlVisualizer'
import { LinearAlgebraCanvas } from '../visualizers/LinearAlgebraCanvas'
import { computeRobustBounds, formatComplex } from '../visualizers/plotHelpers'
import { KatexFormula } from './KatexFormula'
import { MatrixCard, formatNum } from './MatrixCard'

type Theme = 'dark' | 'light'
const sandboxTabs = [
  ['function', '自由函数绘图'],
  ['transfer', '自定义传递函数'],
  ['matrix', '矩阵与行列式'],
] as const

function numeric(text: string) {
  const value = text.trim()
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : NaN
}

function FunctionLab({ theme }: { theme: Theme }) {
  const [fText, setF] = useState('sin(x) + x/3')
  const [gText, setG] = useState('x/3')
  const [xMin, setXMin] = useState('-6')
  const [xMax, setXMax] = useState('6')
  const [a, setA] = useState('0')
  const [b, setB] = useState('3.141592653589793')
  const [derivative, setDerivative] = useState(false)
  const domain = useMemo<Range>(() => [numeric(xMin), numeric(xMax)], [xMin, xMax])
  const plotKey = xMin + ':' + xMax
  const limits = useMemo(() => ({ min: Math.min(-1e9, domain[0]), max: Math.max(1e9, domain[1]) }), [domain])
  const { sampledDomain, sampleWindow, onVisibleXRangeChange } = useViewportSampling(plotKey, domain, limits)

  const result = useMemo(() => {
    try {
      const width = domain[1] - domain[0]
      if (!(width > 0) || !Number.isFinite(width * 401)) throw new RangeError('请输入递增且可采样的有限绘图区间')
      const f = parseExpression(fText)
      const g = gText.trim() ? parseExpression(gText) : null
      const functions = [{ label: 'f(x)', evaluate: f }]
      if (g) functions.push({ label: 'g(x)', evaluate: g })
      if (derivative) {
        functions.push({ label: 'f′(x)', evaluate: (x: number) => {
          const center = f(x)
          if (!Number.isFinite(center)) return NaN
          let h = Math.max(1e-5, 256 * Number.EPSILON * Math.abs(x))
          let previous = NaN
          for (let attempt = 0; attempt < 18; attempt++, h /= 4) {
            if (x - h === x || x + h === x) break
            const left = (center - f(x - h)) / (x - (x - h))
            const right = (f(x + h) - center) / ((x + h) - x)
            const slope = (left + right) / 2
            if (Number.isFinite(slope)) {
              const tolerance = 1e-4 * (1 + Math.abs(slope))
              if (Math.abs(left - right) <= tolerance && Math.abs(previous - slope) <= tolerance) return slope
              previous = slope
            } else if (x && h > Math.abs(x)) {
              h = Math.abs(x)
            }
          }
          return NaN
        } })
      }
      const sample = (range: Range, window?: PlotWindow): Series[] => {
        const count = viewportSampleCount(range, domain, 401, window?.width, window?.gesture)
        return functions.map(({ label, evaluate }) => ({ label, segments: sampleCartesian(evaluate, range, count, [], window) }))
      }
      const series = sample(domain)
      const points = series.flatMap(line => line.segments.flat())
      const lo = numeric(a), hi = numeric(b)
      let integral = '请输入有限积分端点'
      if (Number.isFinite(lo) && Number.isFinite(hi)) {
        const coarse = integrate(f, lo, hi, 256), fine = integrate(f, lo, hi, 1024)
        integral = Number.isFinite(fine) && Math.abs(fine - coarse) <= 0.005 * (1 + Math.abs(fine))
          ? Number(fine.toPrecision(8)).toString() : '采样未得到可靠积分值'
      }
      const ys = points.map(point => point.y).sort((a, b) => a - b)
      const trim = Math.floor(ys.length * 0.015)
      const visible = points.filter(point => point.y >= ys[trim] && point.y <= ys[ys.length - trim - 1])
      const bounds = {
        ...computeRobustBounds(visible, { clampY: Infinity }),
        minX: domain[0], maxX: domain[1],
      }
      return { sample, series, integral, bounds }
    } catch (error) {
      return { error: (error as Error).message }
    }
  }, [fText, gText, domain, a, b, derivative])
  const series = useMemo(() => {
    if (!sampleWindow || !result.sample) return result.series
    return result.sample(sampledDomain, sampleWindow)
  }, [result, sampledDomain, sampleWindow])

  return (
    <div className="sandbox-layout">
      <section className="mode-panel lab-fields" aria-label="绘图设置">
        <label>主函数 f(x)<input value={fText} maxLength={512} onChange={e => setF(e.target.value)} spellCheck={false} /></label>
        <label>对比函数 g(x)<input value={gText} maxLength={512} onChange={e => setG(e.target.value)} spellCheck={false} placeholder="可选" /></label>
        <div className="lab-field-pair">
          <label>x 最小值<input inputMode="decimal" value={xMin} onChange={e => setXMin(e.target.value)} /></label>
          <label>x 最大值<input inputMode="decimal" value={xMax} onChange={e => setXMax(e.target.value)} /></label>
        </div>
        <label className="lab-checkbox"><input type="checkbox" checked={derivative} onChange={e => setDerivative(e.target.checked)} />叠加数值导数 f′(x)</label>
        <div className="lab-field-pair">
          <label>积分下限 a<input inputMode="decimal" value={a} onChange={e => setA(e.target.value)} /></label>
          <label>积分上限 b<input inputMode="decimal" value={b} onChange={e => setB(e.target.value)} /></label>
        </div>
        {'series' in result && (
          <output className="lab-output">
            <KatexFormula tex={'\\int_a^b f(x)\\,\\mathrm{d}x'} /> <span>（Simpson）</span>
            <strong>{result.integral}</strong>
          </output>
        )}
        <details className="lab-help">
          <summary>表达式语法</summary>
          <p>支持 2x、x sin(x)、(x+1)(x−1)、pi、e 及幂运算。log 为常用对数，ln 为自然对数。</p>
          <p>sin, cos, tan, cot, sec, csc, asin, acos, atan, sinh, cosh, tanh, exp, ln, log, sqrt, cbrt, abs, sign, floor</p>
        </details>
      </section>
      {'error' in result ? <p className="mode-panel lab-error" role="status">{result.error}</p> : series && (
        <div className="mode-plot">
          {!series.some(s => s.segments.length) && <p className="mode-empty">区间内没有可绘制的实数值</p>}
          <CartesianCanvas series={series} fixedBounds={result.bounds} viewKey={plotKey} theme={theme}
            onVisibleXRangeChange={onVisibleXRangeChange} />
        </div>
      )}
    </div>
  )
}

const transferPresets = [
  { label: '一阶惯性', num: '1', den: '1, 1', delay: '0' },
  { label: '欠阻尼二阶', num: '4', den: '1, 1.2, 4', delay: '0' },
  { label: '超前校正', num: '1, 2', den: '1, 3, 2', delay: '0' },
  { label: '纯时延', num: '1', den: '1', delay: '1' },
] as const
const transferTabs = [
  ['step', '阶跃'], ['impulse', '冲激'], ['bode', 'Bode'], ['nyquist', 'Nyquist'],
  ['pz', '零极点'], ['analysis', '劳斯表'],
] as const

function coefficients(input: string) {
  const values = input.trim().split(/\s*[,，]\s*|\s+/).map(numeric)
  if (values.length > 9 || !values.every(Number.isFinite))
    throw new RangeError('请输入最多 9 个降幂系数，以逗号或空格分隔')
  return polyTrim(values)
}

type LabProps = { theme: Theme; onSubViewSwitch: SwitchSubview }

function TransferLab({ theme, onSubViewSwitch }: LabProps) {
  const [input, setInput] = useState<{ num: string; den: string; delay: string }>(transferPresets[2])
  const [subView, setSubView] = useState<string>('step')
  const result = useMemo(() => {
    try {
      const delay = input.delay.trim() ? numeric(input.delay) : 0
      if (!Number.isFinite(delay) || delay < 0) throw new RangeError('请输入非负的有限时延')
      const den = coefficients(input.den)
      if (den[0] === 0) throw new RangeError('分母多项式至少有一个非零系数')
      const tf: TransferFunction = {
        num: coefficients(input.num).map(v => v / den[0]),
        den: den.map(v => v / den[0]),
        delay,
      }
      if (![...tf.num, ...tf.den].every(v => Number.isFinite(v) && Math.abs(v) <= 1e50))
        throw new RangeError('归一化后的系数超出可绘图范围')
      const poles = polynomialRoots(tf.den)
      if (!poles.every(z => Number.isFinite(cabs(z)))) throw new RangeError('当前系数无法可靠求出极点')
      const speed = Math.max(1, ...poles.map(cabs))
      const growth = Math.max(0, ...poles.map(z => z.re))
      const decay = Math.min(Infinity, ...poles.filter(z => z.re < -1e-9).map(z => -z.re))
      const duration = Math.min(Math.max(8, 6 / decay), 60, growth > 0 ? 20 / growth : Infinity, 200 / speed)
      if (delay + duration <= delay) throw new RangeError('时延与系统时间尺度相差过大，无法在同一时间轴绘图')
      const maxFrequency = delay > 0 ? Math.min(1000, 100 * Math.PI / delay) : 1000
      const minFrequency = Math.min(0.001, maxFrequency / 1e4)
      return {
        view: {
          kind: 'control' as const,
          ...transferViews(tf, delay + duration),
          routh: routhTable(tf.den),
          margins: stabilityMargins(tf, minFrequency, maxFrequency),
        },
      }
    } catch (error) {
      return { error: (error as Error).message }
    }
  }, [input])
  const tabRef = useActiveIndicator<HTMLDivElement>(result.view ? subView : undefined)

  return (
    <div className="sandbox-layout">
      <section className="mode-panel lab-fields" aria-label="传递函数设置">
        <label>分子系数<input value={input.num} maxLength={200} onChange={e => setInput({ ...input, num: e.target.value })} /></label>
        <label>分母系数<input value={input.den} maxLength={200} onChange={e => setInput({ ...input, den: e.target.value })} /></label>
        <label>时延 τ（秒）<input inputMode="decimal" value={input.delay} onChange={e => setInput({ ...input, delay: e.target.value })} /></label>
        <p className="lab-hint">按降幂输入，逗号或空格分隔。纯时延计入响应和频域，劳斯表检验分母多项式。</p>
        <div className="lab-options" aria-label="考研预设">
          {transferPresets.map(preset => <button className="chip" key={preset.label} onClick={() => setInput(preset)}>{preset.label}</button>)}
        </div>
        {result.view && (
          <div className="lab-output">
            <span>单位负反馈裕度</span>
            <strong>增益 {result.view.margins.gainMarginDb === null ? '无穿越' : formatNum(result.view.margins.gainMarginDb, 2) + ' dB'}</strong>
            <strong>相位 {result.view.margins.phaseMarginDeg === null ? '无穿越' : formatNum(result.view.margins.phaseMarginDeg, 2) + '°'}</strong>
            <span>{result.view.margins.band.map(v => Number(v.toPrecision(3))).join(' – ')} rad/s</span>
          </div>
        )}
      </section>
      {'error' in result ? <p className="mode-panel lab-error" role="status">{result.error}</p> : (
        <div className="mode-plot">
          <div className="viewport-toolbar">
            <div ref={tabRef} className="view-tabs">
              {transferTabs.map(([id, label]) => (
                <button key={id} type="button" className={'view-tab' + (subView === id ? ' active' : '')}
                  aria-pressed={subView === id} onClick={() => {
                    if (id === subView) return
                    onSubViewSwitch(transferTabs.findIndex(t => t[0] === id) < transferTabs.findIndex(t => t[0] === subView) ? -1 : 1,
                      () => setSubView(id))
                  }}>{label}</button>
              ))}
            </div>
          </div>
          <div className="viewport-content"><ControlVisualizer view={result.view} subView={subView} theme={theme} /></div>
        </div>
      )}
    </div>
  )
}

const matrixPresets = {
  Hilbert: (n: number) => matrix(n, n, (i, j) => 1 / (i + j + 1)),
  Vandermonde: (n: number) => vandermonde(Array.from({ length: n }, (_, i) => i + 1)),
  Symmetric: (n: number) => matrix(n, n, (i, j) => 1 + Math.min(i, j) + Number(i === j)),
  Jordan: (n: number) => matrix(n, n, (i, j) => i === j ? 2 : Number(j === i + 1)),
  Singular: (n: number) => matrix(n, n, (i, j) => Number(Math.min(i, n - 2) === j)),
}
type MatrixPreset = keyof typeof matrixPresets

function MatrixLab({ theme }: { theme: Theme }) {
  const [entries, setEntries] = useState(() => [['2', '1'], ['0', '1']])
  const n = entries.length
  const result = useMemo(() => {
    const a = entries.map(row => row.map(numeric))
    if (a.some(row => row.some(value => !Number.isFinite(value) || Math.abs(value) > 1e50))) return null
    const integerEntries = entries.map((row, i) => row.map((entry, j) => /^[+-]?\d+$/.test(entry.trim())
      ? BigInt(entry.trim()) : Number.isSafeInteger(a[i][j]) ? BigInt(a[i][j]) : null))
    const exact = integerEntries.every(row => row.every(value => value !== null))
      ? determinantExact(integerEntries as bigint[][]) : null
    const reduced = rref(a)
    return {
      det: exact === null ? Number(determinant(a).toPrecision(10)).toString() : exact.toString(),
      exact: exact !== null,
      trace: a.reduce((sum, row, i) => sum + row[i], 0),
      rank: reduced.pivots.length,
      rref: reduced.matrix,
      inverse: inverse(a),
      adjugate: adjugate(a),
      eigen: n === 2 ? eigen2(a) : null,
      transform: n === 2 ? transformationLab('transform2', { a: a[0][0], b: a[0][1], c: a[1][0], d: a[1][1] }) : null,
    }
  }, [entries, n])

  return (
    <div className="sandbox-layout">
      <section className="mode-panel lab-fields" aria-label="矩阵输入">
        <label>矩阵阶数<select value={n} onChange={e => {
          const size = Number(e.target.value)
          setEntries(identity(size).map((row, i) => row.map((value, j) => entries[i]?.[j] ?? String(value))))
        }}>{[2, 3, 4, 5].map(size => <option key={size} value={size}>{size} × {size}</option>)}</select></label>
        <div className="lab-options" aria-label="矩阵预设">
          {(Object.keys(matrixPresets) as MatrixPreset[]).map(preset =>
            <button className="chip" key={preset} onClick={() => setEntries(matrixPresets[preset](n).map(row => row.map(String)))}>{preset}</button>)}
        </div>
        <div className="lab-matrix-grid" style={{ '--lab-matrix-order': n } as CSSProperties}>
          {entries.map((row, i) => row.map((entry, j) => (
            <input key={i + '-' + j} aria-label={'第 ' + (i + 1) + ' 行第 ' + (j + 1) + ' 列'}
              inputMode="decimal" maxLength={80} value={entry} onChange={e => {
                const value = e.target.value
                setEntries(prev => prev.map((r, ri) => ri === i ? r.map((v, ci) => ci === j ? value : v) : r))
              }} />
          )))}
        </div>
        {result ? (
          <dl className="lab-matrix-stats">
            <div><dt>行列式（{result.exact ? 'BigInt' : 'LU'}）</dt><dd>{result.det}</dd></div>
            <div><dt>秩</dt><dd>{result.rank}</dd></div>
            <div><dt>迹</dt><dd>{formatNum(result.trace, 6)}</dd></div>
          </dl>
        ) : <p className="lab-error" role="status">请在每个单元格输入有效数字（绝对值 ≤ 10⁵⁰）</p>}
      </section>
      {result && (
        <div className="lab-results">
          {result.transform?.kind === 'transform2' && (
            <div className="mode-plot matrix-preview"><LinearAlgebraCanvas view={result.transform} theme={theme} /></div>
          )}
          {result.eigen && (
            <div className="mode-panel lab-eigen">
              <h3>特征值与特征向量</h3>
              {result.eigen.values.map((value, i) => (
                <div key={i}>λ{i + 1} = {formatComplex(value, 5)}　v{i + 1} = ({result.eigen!.vectors[i].map(v => formatComplex(v, 5)).join(', ')})</div>
              ))}
            </div>
          )}
          <div className="lab-matrix-results">
            {result.inverse ? <MatrixCard title="逆矩阵" matrix={result.inverse} precision={5} /> : <p className="mode-panel">矩阵不可逆</p>}
            <MatrixCard title="伴随矩阵" matrix={result.adjugate} precision={5} />
            <MatrixCard title="行最简形（RREF）" matrix={result.rref} precision={5} />
          </div>
        </div>
      )}
    </div>
  )
}

export function SandboxLab({ theme, onSubViewSwitch }: LabProps) {
  const [active, setActive] = useState<(typeof sandboxTabs)[number][0]>('function')
  return (
    <main className="study-mode sandbox-mode">
      <header className="mode-intro">
        <h1>自由沙盒</h1>
        <nav className="lab-options" aria-label="沙盒实验">
          {sandboxTabs.map(([id, label]) => (
            <button type="button" className={active === id ? 'chip active' : 'chip'} key={id}
              aria-pressed={active === id} onClick={() => {
                if (active === id) return
                onSubViewSwitch(sandboxTabs.findIndex(t => t[0] === id) < sandboxTabs.findIndex(t => t[0] === active) ? -1 : 1,
                  () => setActive(id))
              }}>{label}</button>
          ))}
        </nav>
      </header>
      <div hidden={active !== 'function'}><FunctionLab theme={theme} /></div>
      <div hidden={active !== 'transfer'}><TransferLab theme={theme} onSubViewSwitch={onSubViewSwitch} /></div>
      <div hidden={active !== 'matrix'}><MatrixLab theme={theme} /></div>
    </main>
  )
}
