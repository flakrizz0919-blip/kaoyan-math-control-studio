import { createContext, useContext, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ChevronDown, Keyboard } from 'lucide-react'

const LastInput = createContext<RefObject<HTMLInputElement | null> | null>(null)

export function SandboxInputScope({ children }: { children: ReactNode }) {
  const last = useRef<HTMLInputElement>(null)
  return <LastInput.Provider value={last}>
    <main className="study-mode sandbox-mode" onFocusCapture={e => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') last.current = e.target
    }}>{children}</main>
  </LastInput.Provider>
}

const quickKeys = ['x', 'π', 'e', 'x²', '√()', '|x|', 'sin()', 'cos()', 'tan()', 'ln()', '()', '^', '+', '−', '×', '÷']
const extraKeys = ['y', 't', 'θ', 'r', "y'", '=', 'π/2', '2π', 'arcsin()', 'arccos()', 'arctan()', 'sinh()', 'cosh()', 'piecewise()', 'floor()', 'sgn()']

const transferKeys = ['s', '()', 's²', '^', '*', '/', '+', '-', ',', '.']

export function MathKeypad({ pro = false, transfer = false }: { pro?: boolean; transfer?: boolean }) {
  const last = useContext(LastInput)
  const [open, setOpen] = useState(() => !matchMedia('(max-width: 760px)').matches && !pro)
  function insert(button: HTMLButtonElement, key: string) {
    const panel = button.closest('.sandbox-layout') ?? button.closest('.lab-fields')
    const input = last?.current && panel?.contains(last.current) && last.current.offsetWidth
      ? last.current : Array.from(panel?.querySelectorAll<HTMLInputElement>('input:not([type]), input[type="text"]') ?? [])
        .find(element => element.offsetWidth > 0)
    if (!input) return
    let start = input.selectionStart ?? input.value.length
    const end = input.selectionEnd ?? start
    const selected = input.value.slice(start, end)
    let replacement = key
    let caret: number
    if (key === '清空') {
      input.select()
      input.setRangeText('', 0, input.value.length, 'end')
      caret = 0
    } else {
      if (key === '⌫') {
        if (start === end) start = Math.max(0, start - 1)
        replacement = ''
      } else if (key === 'x²' || key === 's²') replacement = selected ? '(' + selected + ')^2' : '^2'
      else if (key === '|x|') replacement = '|' + selected + '|'
      else if (key.endsWith('()')) replacement = key.slice(0, -1) + selected + ')'
      if (input.maxLength >= 0 && input.value.length - (end - start) + replacement.length > input.maxLength) return
      input.setRangeText(replacement, start, end, 'end')
      const inside = !selected && (key === '|x|' || key.endsWith('()'))
      caret = start + replacement.length - Number(inside)
    }
    input.focus({ preventScroll: true })
    input.setSelectionRange(caret, caret)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  return <section className="math-keypad">
    <button type="button" className="keypad-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Keyboard size={15} aria-hidden="true" /> 数学键盘 <ChevronDown size={14} aria-hidden="true" />
    </button>
    {open && <div className="keypad-keys" data-pro={pro && !transfer}>{[...(transfer ? transferKeys : quickKeys), ...(pro && !transfer ? extraKeys : []), '⌫', '清空'].map(key =>
      <button key={key} type="button" className={key === '清空' ? 'key-clear' : undefined}
        onMouseDown={e => e.preventDefault()} onClick={e => insert(e.currentTarget, key)}>{key}</button>)}</div>}
  </section>
}
