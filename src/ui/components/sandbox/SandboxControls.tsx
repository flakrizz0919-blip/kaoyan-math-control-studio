import { useActiveIndicator } from '../../useActiveIndicator'
import type { SwitchSubview } from '../../useNavigationMotion'
import { parseConstant } from '../../../engine/expressionParser'
import type { Range } from '../../../types'

export interface LabProps {
  theme: 'dark' | 'light'
  onSubViewSwitch: SwitchSubview
}

export function SandboxTabs<T extends string>({ options, value, onChange, onSubViewSwitch, label }: {
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (id: T) => void
  onSubViewSwitch: SwitchSubview
  label: string
}) {
  const indicator = useActiveIndicator<HTMLDivElement>(value)
  return <div className="sandbox-tabs view-tabs" role="group" aria-label={label} ref={indicator}>
    {options.map(([id, title], i) => <button type="button" key={id}
      className={'view-tab' + (value === id ? ' active' : '')} aria-pressed={id === value}
      onClick={() => {
        if (id !== value) onSubViewSwitch(i - options.findIndex(option => option[0] === value), () => onChange(id))
      }}>{title}</button>)}
  </div>
}

export function RangeFields({ label, value, onChange }: {
  label: string
  value: [string, string]
  onChange: (value: [string, string]) => void
}) {
  return <fieldset className="range-fields">
    <legend>{label}</legend>
    <div className="range-inputs">
      <input aria-label={label + '下限'} value={value[0]} maxLength={512} onChange={e => onChange([e.target.value, value[1]])} />
      <span aria-hidden="true">至</span>
      <input aria-label={label + '上限'} value={value[1]} maxLength={512} onChange={e => onChange([value[0], e.target.value])} />
    </div>
  </fieldset>
}

export function parsePlotRange([a, b]: [string, string]): Range {
  const range: Range = [parseConstant(a), parseConstant(b)]
  const width = range[1] - range[0]
  if (!(width > 0) || !Number.isFinite(width * 2401)) throw new RangeError('绘图区间须为递增的有限数值')
  return range
}

export function calculate<T>(read: () => T): { ok: true; data: T } | { ok: false; error: string } {
  try { return { ok: true, data: read() } }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : '请检查输入' } }
}
