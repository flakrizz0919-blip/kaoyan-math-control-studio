import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

type NavigationKind = 'experiment' | 'workspace' | 'mobile' | 'subview' | 'subject' | 'overlay'
export type SwitchSubview = (direction: number, update: () => void) => void

export function useNavigationMotion(workspace: string, mobile: boolean) {
  const shellRef = useRef<HTMLDivElement>(null)
  const lastSwitchAt = useRef(-Infinity)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const transition = useRef<ViewTransition | null>(null)
  const pendingCommit = useRef<(() => void) | null>(null)
  const [rapidNav, setRapidNav] = useState(false)
  const [motion, setMotion] = useState<{ kind: NavigationKind; direction: number; rapid: boolean; native: boolean }>()

  const finishPendingNavigation = useCallback(() => {
    if (!pendingCommit.current) return
    transition.current?.skipTransition()
    pendingCommit.current()
  }, [])

  const navigate = useCallback((kind: NavigationKind, direction = 1, update?: () => void) => {
    const now = performance.now()
    const rapid = now - lastSwitchAt.current <= 220
    lastSwitchAt.current = now
    clearTimeout(settleTimer.current)
    if (rapid) settleTimer.current = setTimeout(() => setRapidNav(false), 260)
    // Finish a queued update exactly once if another input beats the snapshot.
    transition.current?.skipTransition()
    pendingCommit.current?.()
    transition.current = null
    const root = document.documentElement
    delete root.dataset.studioMotion
    const native = !rapid && !!update && kind !== 'overlay' && !!document.startViewTransition &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    const apply = () => {
      setRapidNav(rapid)
      setMotion({ kind, direction, rapid, native })
      update?.()
    }
    if (!native) { apply(); return }

    root.dataset.studioMotion = kind
    root.style.setProperty('--page-glide', direction * 5 + 'px')
    const commit = () => {
      if (pendingCommit.current !== commit) return
      pendingCommit.current = null
      flushSync(apply)
    }
    pendingCommit.current = commit
    const current = document.startViewTransition(commit)
    current.ready.catch(() => { /* A later switch can skip this snapshot. */ })
    transition.current = current
    current.finished.finally(() => {
      if (transition.current === current) {
        transition.current = null
        delete root.dataset.studioMotion
      }
    })
  }, [])
  useEffect(() => () => {
    clearTimeout(settleTimer.current)
    transition.current?.skipTransition()
    pendingCommit.current = null
  }, [])

  const animatePanels = useEffectEvent(() => {
    const shell = shellRef.current
    if (!shell || !motion || motion.native || matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let selector: string
    switch (motion.kind) {
      case 'workspace':
        selector = '.workspace-frame'
        break
      case 'mobile':
        if (!mobile) return
        selector = '.studio-body > :is(.stage-pane, .sidebar-pane, .inspector-pane)'
        break
      case 'experiment':
        selector = '.stage-hero-top, .stage-hero .variant-preset-bar, .stage-pane .viewport-content'
        break
      case 'subview':
        selector = workspace === 'sandbox' ? '.sandbox-mode > div:not([hidden])'
          : workspace === 'quiz' ? '.quiz-viewport .viewport-content' : '.stage-pane .viewport-content'
        break
      case 'overlay':
        return
      case 'subject':
        selector = '.catalog-list'
        break
    }

    const from: Keyframe = { opacity: motion.rapid ? 0.96 : 0.78 }
    if (!motion.rapid) {
      from.transform = motion.kind === 'workspace' ? 'scale(0.992)' : `translateX(${motion.direction * 5}px)`
    }
    const easing = getComputedStyle(shell).getPropertyValue('--ease-apple').trim()
    const animations = [...shell.querySelectorAll<HTMLElement>(selector)]
      .filter(node => node.offsetWidth > 0 && getComputedStyle(node).display !== 'contents')
      .map(node => node.animate([from, { opacity: 1 }], { duration: motion.rapid ? 55 : 200, easing }))
    return () => animations.forEach(animation => animation.cancel())
  })
  useLayoutEffect(() => animatePanels(), [motion])

  return { shellRef, rapidNav, navigate, finishPendingNavigation }
}
