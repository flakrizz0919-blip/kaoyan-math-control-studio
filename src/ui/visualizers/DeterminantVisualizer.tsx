import { CheckCircle2, Sparkles } from 'lucide-react'
import type { DeterminantModel, Matrix } from '../../types'
import type { IdentityCheck } from '../../engine/determinants'
import { MatrixCard, formatNum } from '../components/MatrixCard'

interface DeterminantViewData {
  kind: 'determinant'
  entries: Matrix
  analytical: number
  numerical: number
  exactInteger: string | null
  checks: IdentityCheck[]
  auxiliaryMatrices: Record<string, Matrix>
  expansion: {
    row: number
    column: number
    entry: number
    minor: number
    cofactor: number
    term: number
  }[]
}

const AUX_TITLES: Record<string, string> = {
  B: '对比矩阵 B',
  AB: '乘积矩阵 AB',
  kA: '数乘矩阵 kA',
  adjugate: '伴随矩阵 A*',
  inverse: '逆矩阵 A⁻¹',
  source: '原始列向量矩阵',
  u: '列向量 u',
  vT: '行向量 vᵀ',
  bordered: '加边升阶矩阵',
  transpose: '转置矩阵 Aᵀ',
  A: '左上子块 A',
  C: '左下子块 C',
  D: '右下子块 D',
  schur: '舒尔补 D − CA⁻¹B',
}

function structureFrame(model: DeterminantModel | undefined, n: number, i: number, j: number) {
  if (model === 'schurComplement' || model === 'blockAnti' || model === 'blockUpper') {
    const r = Math.floor(n / 2), c = model === 'blockAnti' ? n - r : r
    return [i < r === (j < c) ? 'block-major' : 'block-minor',
      i === r ? 'block-top' : '', j === c ? 'block-left' : ''].join(' ')
  }
  if (model === 'skewSymmetric' && i === j) return 'zero-diagonal'
  if (model === 'arrowhead' && (i === 0 || j === 0)) return 'matrix-band'
  if ((model === 'tridiagonal' || model === 'cofactor') && Math.abs(i - j) === 1) return 'matrix-band'
  const diagonal = model === 'anti' ? i + j === n - 1 : i === j
  if (diagonal && model && ['anti', 'upper', 'lower', 'arrowhead', 'tridiagonal', 'constantTriangle', 'cofactor'].includes(model))
    return 'matrix-diagonal'
  return ''
}

const IDENTITY_LABELS: Record<string, string> = {
  inverse: '逆矩阵行列式', Laplace: '拉普拉斯展开', AB: '乘积 |AB|', kA: '数乘 |kA|',
}

export function DeterminantVisualizer({ view, model, onParamChange }: {
  view: DeterminantViewData
  model?: DeterminantModel
  onParamChange?: (key: string, value: number) => void
}) {
  const highlightRow = view.expansion.length ? view.expansion[0].row : undefined

  return (
    <div className="lab-scroll-view anim-enter">
      {/* Top Hero Readout Banner */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 10,
        }}
      >
        <div className="metric-box">
          <span className="metric-label">解析公式值 (Analytical)</span>
          <span className="metric-value ok">{formatNum(view.analytical, 4)}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">数值消元值 (LU)</span>
          <span className="metric-value">{formatNum(view.numerical, 4)}</span>
        </div>
        {view.exactInteger !== null && (
          <div className="metric-box">
            <span className="metric-label">精确整数值 (BigInt Bareiss)</span>
            <span className="metric-value" style={{ color: 'var(--accent-primary)' }}>
              {view.exactInteger}
            </span>
          </div>
        )}
        <div className="metric-box">
          <span className="metric-label">矩阵阶数 & 奇异性</span>
          <span className={`metric-value ${Math.abs(view.numerical) < 1e-9 ? 'warn' : 'ok'}`}>
            {view.entries.length}×{view.entries.length} ·{' '}
            {Math.abs(view.numerical) < 1e-9 ? '奇异 (det=0)' : '满秩可逆'}
          </span>
        </div>
      </div>

      {/* Main Determinant Matrix Display */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
        <MatrixCard
          title={`当前 ${view.entries.length} 阶行列式 det(A)`}
          subtitle={highlightRow !== undefined ? `点击行切换展开 · i = ${highlightRow + 1}` : undefined}
          matrix={view.entries}
          determinantStyle
          highlightRow={highlightRow}
          onSelectRow={model === 'cofactor' && onParamChange ? row => onParamChange('row', row + 1) : undefined}
          cellFrame={(i, j) => structureFrame(model, view.entries.length, i, j)}
          precision={2}
        />

        {/* Identity Verification Badges */}
        {view.checks.length > 0 && (
          <div className="inspector-section" style={{ flex: '1 1 260px' }}>
            <div className="section-title">
              <Sparkles size={14} color="var(--accent-secondary)" />
              考研核心恒等式实时核验
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>性质 / 公式</th>
                  <th>左端计算</th>
                  <th>右端理论</th>
                  <th>核验</th>
                </tr>
              </thead>
              <tbody>
                {view.checks.map((chk) => {
                  const ok =
                    chk.left !== null &&
                    chk.right !== null &&
                    Math.abs(chk.left - chk.right) <= 1e-5 * Math.max(1, Math.abs(chk.right))
                  return (
                    <tr key={chk.label}>
                      <td>{IDENTITY_LABELS[chk.label] ?? chk.label}</td>
                      <td>{chk.left === null ? '奇异不可逆' : formatNum(chk.left, 3)}</td>
                      <td>{chk.right === null ? '—' : formatNum(chk.right, 3)}</td>
                      <td>
                        {chk.left === null ? (
                          <span style={{ color: 'var(--accent-linear)' }}>跳过</span>
                        ) : (
                          <span
                            style={{
                              color: ok ? 'var(--accent-secondary)' : 'var(--accent-danger)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <CheckCircle2 size={13} />
                            {ok ? '成立' : '偏差'}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cofactor Row Expansion Table */}
      {view.expansion.length > 0 && (
        <div className="inspector-section">
          <div className="section-title">
            按第 {view.expansion[0].row + 1} 行拉普拉斯展开逐项明细
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>位置 (i, j)</th>
                  <th>元素 aᵢⱼ</th>
                  <th>符号 (−1)ⁱ⁺ʲ</th>
                  <th>余子式 Mᵢⱼ</th>
                  <th>代数余子式 Aᵢⱼ</th>
                  <th>乘积项 aᵢⱼAᵢⱼ</th>
                </tr>
              </thead>
              <tbody>
                {view.expansion.map((e) => (
                  <tr key={e.column} className={Math.abs(e.term) > 1e-9 ? 'row-highlight' : ''}>
                    <td>
                      ({e.row + 1}, {e.column + 1})
                    </td>
                    <td>{formatNum(e.entry, 2)}</td>
                    <td>{(e.row + e.column) % 2 === 0 ? '+1' : '−1'}</td>
                    <td>{formatNum(e.minor, 3)}</td>
                    <td>{formatNum(e.cofactor, 3)}</td>
                    <td style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
                      {formatNum(e.term, 3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Auxiliary Matrices (e.g., Schur complement, Adjugate, Bordered, Gram-Schmidt) */}
      {Object.keys(view.auxiliaryMatrices).length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="section-title">关联矩阵与构造中间块</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {Object.entries(view.auxiliaryMatrices).map(([key, mat]) => (
              <MatrixCard key={key} title={model === 'schurComplement' && key === 'B' ? '右上子块 B' : AUX_TITLES[key] ?? '关联矩阵'} matrix={mat} precision={2} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
