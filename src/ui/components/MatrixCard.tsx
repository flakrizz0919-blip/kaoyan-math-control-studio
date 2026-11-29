import type { Matrix } from '../../types'

interface MatrixCardProps {
  title?: string
  subtitle?: string
  matrix: Matrix
  determinantStyle?: boolean
  highlightRow?: number
  highlightCol?: number
  onSelectRow?: (row: number) => void
  cellFrame?: (row: number, column: number) => string
  precision?: number
  significant?: boolean
}

export function formatNum(v: number, precision = 3, significant = false): string {
  if (!Number.isFinite(v)) return '∞'
  if (significant) return String(Number(v.toPrecision(precision)))
  if (Math.abs(v) < 1e-10) return '0'
  if (Number.isInteger(v) && Math.abs(v) < 1e7) return String(v)
  if (Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3) return v.toExponential(2)
  return Number(v.toFixed(precision)).toString()
}

export function MatrixCard({
  title,
  subtitle,
  matrix,
  determinantStyle = false,
  highlightRow,
  highlightCol,
  precision = 3,
  significant = false,
  onSelectRow,
  cellFrame,
}: MatrixCardProps) {
  const cols = matrix[0]?.length ?? 0
  if (!matrix.length || !cols) return null

  return (
    <div className="matrix-card">
      {(title || subtitle) && (
        <div className="matrix-title">
          <span>{title}</span>
          {subtitle && <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{subtitle}</span>}
        </div>
      )}
      <div
        className={`matrix-bracket-wrap ${determinantStyle ? 'det-bars' : ''}`}
        style={{ '--matrix-cols': cols } as React.CSSProperties}
      >
        {matrix.map((row, i) => {
          const cells = row.map((val, j) => {
            const sign = (significant ? val === 0 : Math.abs(val) < 1e-10) ? 'zero' : val > 0 ? 'pos' : 'neg'
            return (
              <span key={j} className={`matrix-cell ${sign} ${cellFrame?.(i, j) ?? ''} ${highlightCol === j ? 'highlight' : ''}`}
                title={`(${i + 1}, ${j + 1}) = ${val}`}>{formatNum(val, precision, significant)}</span>
            )
          })
          return onSelectRow ? (
            <button type="button" key={i} className="matrix-row" aria-pressed={highlightRow === i}
              aria-label={`按第 ${i + 1} 行展开`} onClick={() => onSelectRow(i)}>{cells}</button>
          ) : <div key={i} className="matrix-row" data-highlight={highlightRow === i || undefined}>{cells}</div>
        })}
      </div>
    </div>
  )
}
