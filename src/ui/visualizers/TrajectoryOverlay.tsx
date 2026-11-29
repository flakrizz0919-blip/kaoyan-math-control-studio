import { useEffect, useRef } from 'react'
import type { Point } from '../../types'
import { readCanvasColors, setupHiDPICanvas, type PlotTransform } from './plotHelpers'

/** Transparent animation layer. The sampled field, contours and axes stay on the backing canvas. */
export function TrajectoryOverlay({ paths, transform, theme }: {
  paths: Point[][]
  transform: PlotTransform
  theme?: 'dark' | 'light'
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const start = useRef(performance.now())
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const setup = setupHiDPICanvas(el)
    if (!setup) return
    const { ctx, width, height } = setup
    const { pad, plotW, plotH } = transform
    const colors = readCanvasColors(el)
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const tracks = paths.map(path => {
      const points: Point[] = []
      for (const p of path) {
        const x = transform.toPxX(p.x), y = transform.toPxY(p.y)
        if (!Number.isFinite(x + y)) break
        points.push({ x, y })
        if (points.length > 1 && (x < pad.left || x > pad.left + plotW || y < pad.top || y > pad.top + plotH)) break
      }
      return points
    })
    let frame = 0
    let visible = true
    function draw(now: number) {
      ctx.clearRect(0, 0, width, height)
      ctx.save()
      ctx.beginPath()
      ctx.rect(pad.left, pad.top, plotW, plotH)
      ctx.clip()
      tracks.forEach((path, index) => {
        if (path.length < 2) return
        const elapsed = Math.max(0, now - start.current)
        const phase = motion.matches ? 0.32 : (elapsed / 4800 + index * 0.13) % 1
        const head = phase * (path.length - 1)
        const at = (position: number) => {
          const k = Math.floor(position)
          const a = path[k], b = path[Math.min(k + 1, path.length - 1)]
          const f = position - k
          return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
        }
        const color = colors.palette[index % colors.palette.length]
        const tail = Math.max(0, head - (path.length - 1) * 0.1)
        let previous = at(tail)
        ctx.lineCap = 'round'
        ctx.strokeStyle = color
        for (let i = 1; i <= 12; i++) {
          const weight = i / 12
          const point = at(tail + (head - tail) * weight)
          ctx.lineWidth = 1 + weight * 3
          ctx.globalAlpha = weight * 0.9
          ctx.beginPath()
          ctx.moveTo(previous.x, previous.y)
          ctx.lineTo(point.x, point.y)
          ctx.stroke()
          previous = point
        }
        ctx.save()
        ctx.globalAlpha = 1
        ctx.fillStyle = theme === 'light' ? color : '#f3fffc'
        ctx.shadowColor = color
        ctx.shadowBlur = 9
        ctx.beginPath()
        ctx.arc(previous.x, previous.y, index === 0 ? 3.7 : 2.7, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      })
      ctx.restore()
      if (visible && !motion.matches && !document.hidden) frame = requestAnimationFrame(draw)
    }
    const restart = () => { cancelAnimationFrame(frame); if (visible) draw(performance.now()) }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; restart() })
    observer.observe(el)
    motion.addEventListener('change', restart)
    document.addEventListener('visibilitychange', restart)
    restart()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      motion.removeEventListener('change', restart)
      document.removeEventListener('visibilitychange', restart)
    }
  }, [paths, transform, theme])
  return <canvas ref={canvas} className="trajectory-overlay" aria-hidden="true" />
}
