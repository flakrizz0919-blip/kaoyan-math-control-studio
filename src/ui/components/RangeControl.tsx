import type { CSSProperties } from 'react'

interface RangeControlProps {
  label: string
  min: number
  max: number
  step: number
  value: number
  active?: boolean
  onChange: (value: number) => void
}

export function RangeControl({ label, min, max, step, value, active, onChange }: RangeControlProps) {
  const fill = Math.max(0, Math.min(100, 100 * (value - min) / (max - min || 1)))
  return (
    <input
      type="range" className="slider-input" aria-label={label}
      min={min} max={max} step={step} value={value}
      data-active={active || undefined}
      style={{ '--fill': fill + '%' } as CSSProperties}
      onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
    />
  )
}
