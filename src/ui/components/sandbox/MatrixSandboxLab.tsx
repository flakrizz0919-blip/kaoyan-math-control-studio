import { useMemo, useState } from 'react'
import { transformationLab } from '../../../engine/algebraLab'
import { vandermonde } from '../../../engine/determinants'
import { eigen2, identity, matrix } from '../../../engine/matrix'
import { analyzeSandboxMatrix } from '../../../engine/sandboxAlgebra'
import type { SwitchSubview } from '../../useNavigationMotion'
import { LinearAlgebraCanvas } from '../../visualizers/LinearAlgebraCanvas'
import { formatComplex } from '../../visualizers/plotHelpers'
import { KatexFormula } from '../KatexFormula'
import { MatrixCard, formatNum } from '../MatrixCard'
import { MatrixEditor } from './MatrixEditor'

const presets = [
  { label: '对称二次型', create: (n: number) => matrix(n, n, (i, j) => i === j ? 3 : 1) },
  { label: 'Jordan 块', create: (n: number) => matrix(n, n, (i, j) => i === j ? 2 : Number(j === i + 1)) },
  { label: '奇异矩阵', create: (n: number) => matrix(n, n, (i, j) => Number(Math.min(i, n - 2) === j)) },
  { label: 'Hilbert', create: (n: number) => matrix(n, n, (i, j) => 1 / (i + j + 1)) },
  { label: 'Vandermonde', create: (n: number) => vandermonde(Array.from({ length: n }, (_, i) => i + 1)) },
  { label: '爪形矩阵', create: (n: number) => matrix(n, n, (i, j) => i === j ? i + 2 : Number(i === 0 || j === 0)) },
  { label: '三对角', create: (n: number) => matrix(n, n, (i, j) => i === j ? 2 : -Number(Math.abs(i - j) === 1)) },
  { label: '反对称', create: (n: number) => matrix(n, n, (i, j) => Math.sign(j - i)) },
]

function polynomialTex(coeff: number[]) {
  return coeff.flatMap((c, i) => {
    if (!c) return []
    const power = coeff.length - i - 1
    const magnitude = Math.abs(c)
    const factor = power && magnitude === 1 ? '' : Number(magnitude.toPrecision(6)).toString().replace(/e([+-]?\d+)$/, '\\cdot 10^{$1}')
    return [(c < 0 ? '-' : i ? '+' : '') + factor + (power === 1 ? '\\lambda' : power ? '\\lambda^{' + power + '}' : '')]
  })
}

export function MatrixSandboxLab({ theme, pro }: {
  theme: 'dark' | 'light'; pro: boolean; onSubViewSwitch: SwitchSubview
}) {
  const [entries, setEntries] = useState([['2', '1'], ['0', '1']])
  const n = entries.length
  const result = useMemo(() => {
    try {
      const stats = analyzeSandboxMatrix(entries), a = stats.matrix
      const transform = n === 2 ? transformationLab('transform2', { a: a[0][0], b: a[0][1], c: a[1][0], d: a[1][1] }) : null
      return { stats, transform, eigen: n === 2 && pro ? eigen2(a) : null }
    } catch (err) { return { error: (err as Error).message } }
  }, [entries, n, pro])
  const stats = result.stats
  return <div className="sandbox-layout">
    <section className="mode-panel lab-fields" aria-label="矩阵输入">
      <label>矩阵阶数<select value={n} onChange={e => {
        setEntries(identity(Number(e.currentTarget.value)).map((row, i) => row.map((v, j) => entries[i]?.[j] ?? String(v))))
      }}>{(pro ? [2, 3, 4, 5, 6] : [2, 3, 4]).map(size => <option key={size} value={size}>{size} × {size}</option>)}</select></label>
      <MatrixEditor label="矩阵 A" entries={entries} onChange={setEntries} />
      <p className="lab-hint">可输入分数、根式，或直接粘贴表格。</p>
      <div className="lab-options" aria-label="矩阵模板">
        {(pro ? presets : presets.slice(0, 4)).map(preset => <button type="button" key={preset.label} className="chip"
          onClick={() => setEntries(preset.create(n).map(row => row.map(String)))}>{preset.label}</button>)}
      </div>
      {stats && <dl className="lab-matrix-stats">
        <div><dt>行列式 · {stats.exactDeterminant === null ? 'LU' : 'BigInt'}</dt><dd>{stats.exactDeterminant?.toString() ?? Number(stats.determinant.toPrecision(10)).toString()}</dd></div>
        <div><dt>秩 rank(A)</dt><dd>{stats.rank}</dd></div>
        <div><dt>迹 tr(A)</dt><dd>{formatNum(stats.trace, 7, true)}</dd></div>
      </dl>}
    </section>
    {stats ? <div className="lab-results">
      {result.transform?.kind === 'transform2' && <div className="mode-plot matrix-preview"><LinearAlgebraCanvas view={result.transform} theme={theme} /></div>}
      {pro && <section className="mode-panel lab-eigen">
        <h3>特征多项式与特征值</h3>
        <div className="sandbox-characteristic"><KatexFormula tex={'\\det(\\lambda I-A)='} />
          {polynomialTex(stats.characteristicPolynomial).map((term, i) => <KatexFormula key={i} tex={term} />)}</div>
        <p>λ = {stats.eigenvalues.map(z => formatComplex(z, 6, true)).join('，')}</p>
        {result.eigen && result.eigen.vectors.map((v, i) => <p key={i}>
          λ = {formatComplex(result.eigen!.values[i], 6, true)}　特征向量 ({v.map(z => formatComplex(z, 5, true)).join(', ')})
        </p>)}
        {stats.inertia && <p>二次型{stats.definiteness}　(p, q) = ({stats.inertia.p}, {stats.inertia.q})　零特征值 {stats.inertia.zero} 个</p>}
      </section>}
      <div className="lab-matrix-results">
        {stats.inverse ? <MatrixCard title="逆矩阵" matrix={stats.inverse} precision={5} significant /> : <p className="mode-panel">矩阵不可逆</p>}
        <MatrixCard title="行最简形（RREF）" matrix={stats.rref} precision={5} significant />
        {pro && <MatrixCard title="伴随矩阵" matrix={stats.adjugate} precision={5} significant />}
      </div>
    </div> : <p className="mode-panel lab-error" role="status">{result.error}</p>}
  </div>
}
