import { memo, useMemo } from 'react'
import katex from 'katex'

interface KatexFormulaProps {
  tex: string
  displayMode?: boolean
  className?: string
}

const renderCache = new Map<string, string>()

export const KatexFormula = memo(function KatexFormula({ tex, displayMode = false, className }: KatexFormulaProps) {
  const html = useMemo(() => {
    const key = `${displayMode ? 'D' : 'I'}:${tex}`
    const cached = renderCache.get(key)
    if (cached !== undefined) return cached
    try {
      const rendered = katex.renderToString(tex, {
        displayMode,
        throwOnError: false,
        strict: 'ignore',
      })
      if (renderCache.size > 1500) renderCache.clear()
      renderCache.set(key, rendered)
      return rendered
    } catch {
      return tex
    }
  }, [tex, displayMode])

  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
})
