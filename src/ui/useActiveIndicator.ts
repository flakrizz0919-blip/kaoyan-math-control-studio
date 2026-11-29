import { useLayoutEffect, useRef } from 'react'

export function useActiveIndicator<T extends HTMLElement>(active: string | undefined) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const nav = ref.current
    if (!nav) return
    const button = nav.querySelector<HTMLButtonElement>(':scope > .active, :scope > [aria-pressed="true"]')
    if (!button) {
      nav.removeAttribute('data-indicator')
      return
    }
    const measure = () => {
      nav.style.setProperty('--indicator-x', button.offsetLeft + 'px')
      nav.style.setProperty('--indicator-y', button.offsetTop + 'px')
      nav.style.setProperty('--indicator-width', button.offsetWidth + 'px')
      nav.style.setProperty('--indicator-height', button.offsetHeight + 'px')
      nav.toggleAttribute('data-indicator', button.offsetWidth > 0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    for (const child of nav.children) observer.observe(child)
    return () => observer.disconnect()
  }, [active])
  return ref
}
