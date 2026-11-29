import type { CSSProperties } from 'react'

interface MatrixEditorProps {
  label: string
  entries: string[][]
  onChange: (entries: string[][]) => void
}

export function MatrixEditor({ label, entries, onChange }: MatrixEditorProps) {
  const cols = entries[0].length
  const setCells = (row: number, col: number, cells: string[][]) => onChange(
    entries.map((values, i) => values.map((old, j) => cells[i - row]?.[j - col] ?? old))
  )
  return <div role="group" aria-label={label} className="lab-matrix-grid" style={{ '--lab-matrix-order': cols } as CSSProperties}>
    {entries.map((row, i) => row.map((entry, j) => <input key={i + '-' + j} value={entry} spellCheck={false}
      aria-label={label + ' 第 ' + (i + 1) + ' 行第 ' + (j + 1) + ' 列'} maxLength={80}
      onChange={e => setCells(i, j, [[e.currentTarget.value]])}
      onPaste={e => {
        const pasted = e.clipboardData.getData('text').trim()
        if (!/[\t\n,，;]/.test(pasted)) return
        const cells = pasted.slice(0, 4096).split(/[\r\n;]+/).map(line =>
          line.split(/[\t,，]/).map(value => value.trim().slice(0, 80)))
        e.preventDefault()
        setCells(i, j, cells)
      }} />))}
  </div>
}
