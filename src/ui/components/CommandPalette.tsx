import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import type { CatalogItem } from '../../types'
import { createSearchIndex } from '../../engine'
import { SUBJECT_COLORS, SUBJECT_SHORT } from '../visualizers/plotHelpers'
import { KatexFormula } from './KatexFormula'

interface CommandPaletteProps {
  open: boolean
  catalog: readonly CatalogItem[]
  onClose: () => void
  onSelect: (id: string) => void
}

export function CommandPalette({ open, catalog, onClose, onSelect }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const search = useMemo(() => createSearchIndex(catalog), [catalog])

  const results = useMemo(() => search({ query, sort: 'relevance' }).items.slice(0, 18), [search, query])

  useEffect(() => {
    if (open) {
      setQuery('')
      setFocused(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  if (!open) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="快捷搜索" className="command-modal" onClick={(e) => e.stopPropagation()}>
        <div className="command-input-bar">
          <Search size={18} color="var(--accent-primary)" />
          <input
            ref={inputRef}
            aria-label="搜索全部实验"
            type="text"
            className="command-input"
            placeholder="搜索名称、公式或拼音首字母"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setFocused(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setFocused((i) => Math.min(results.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setFocused((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter' && results[focused]) {
                onSelect(results[focused].id)
                onClose()
              }
            }}
          />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={15} />
          </button>
        </div>

        <div className="command-results">
          {results.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`command-item ${idx === focused ? 'focused' : ''}`}
              onMouseEnter={() => setFocused(idx)}
              onClick={() => {
                onSelect(item.id)
                onClose()
              }}
            >
              <div className="command-item-main">
                <div className="command-item-heading">
                  <span className="subject-dot" style={{ background: SUBJECT_COLORS[item.subject] }} />
                  <span className="command-item-title">{item.name}</span>
                  <span className="mini-tag">{SUBJECT_SHORT[item.subject]}</span>
                </div>
                <span className="command-item-description">
                  {item.category} · {item.englishName}
                </span>
              </div>
              <div className="command-item-formula">
                <KatexFormula tex={item.formulaLatex} />
              </div>
            </button>
          ))}
          {results.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              没有匹配结果，换个关键词试试
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
