import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import type { CurvePoint, Distribution, Point, Range, Series } from '../../types'
import type { PlotWindow } from '../useViewportSampling'
import { TrajectoryOverlay } from './TrajectoryOverlay'
import {
  type CanvasColors,
  type PlotTransform,
  drawDirectionArrows,
  type ViewportBounds,
  computeRobustBounds,
  createPlotTransform,
  drawArrow,
  drawGridAndAxes,
  fitAspectBounds,
  formatTick,
  readCanvasColors,
  setupHiDPICanvas,
  traceCurve,
} from './plotHelpers'

type PlotTone = 'accent' | 'danger' | 'green' | 'amber' | 'violet' | 'blue' | 'label'
export type PlotUnderlay = (ctx: CanvasRenderingContext2D, tf: PlotTransform, colors: CanvasColors) => void
const EMPTY: never[] = []
const FULL_PAD = { top: 24, right: 20, bottom: 38, left: 48 }
const SMALL_PAD = { top: 20, right: 10, bottom: 32, left: 35 }

export interface PlotMarker {
  x: number
  y: number
  label?: string
  tone?: PlotTone
  color?: string
  pulse?: boolean
  dropToAxis?: boolean
  emphasis?: boolean
  shape?: 'circle' | 'cross' | 'diamond' | 'ring'
}

export interface ReferenceLine {
  axis: 'x' | 'y'
  value: number
  label?: string
  tone?: PlotTone
  color?: string
  dashed?: boolean
}

interface CartesianCanvasProps {
  series: Series[]
  distributions?: Distribution[]
  markers?: PlotMarker[]
  referenceLines?: ReferenceLine[]
  xLabel?: string
  yLabel?: string
  logX?: boolean
  aspectEqual?: boolean
  polarGuides?: boolean
  compact?: boolean
  animateKey?: string
  fixedBounds?: ViewportBounds
  initialXRange?: Range
  initialYRange?: Range
  framingSeries?: Series[]
  viewKey?: string
  onVisibleXRangeChange?: (window: PlotWindow | null) => void
  theme?: 'dark' | 'light'
  underlay?: PlotUnderlay
  unitCircle?: boolean
  directions?: 'primary' | 'all'
  fillToAxis?: boolean
  flow?: Point[][]
  showSeriesLegend?: boolean
  annotations?: React.ReactNode
}

export function CartesianCanvas({
  series,
  distributions = EMPTY,
  markers = EMPTY,
  referenceLines = EMPTY,
  xLabel = 'x',
  yLabel = 'y',
  logX = false,
  aspectEqual = false,
  polarGuides = false,
  compact = false,
  animateKey,
  fixedBounds,
  initialXRange,
  initialYRange,
  framingSeries = series,
  viewKey = xLabel + '/' + yLabel + '/' + compact,
  onVisibleXRangeChange,
  underlay, unitCircle, directions, fillToAxis, flow, annotations, showSeriesLegend = true,
  theme,
}: CartesianCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 640, height: 380 })
  const [viewOffset, setViewOffset] = useState<{ cx: number; cy: number; scale: number; spanX: number; spanY: number } | null>(null)
  const [pointer, setPointer] = useState<(Point & { radius: number }) | null>(null)
  const pad = compact ? SMALL_PAD : FULL_PAD
  const [reveal, setReveal] = useState(1)
  const [cameraKey, setCameraKey] = useState(viewKey)
  if (cameraKey !== viewKey) {
    setCameraKey(viewKey)
    setViewOffset(null)
    setPointer(null)
  }

  const dragRef = useRef<{
    active: boolean
    startX: number
    startY: number
    startCx: number
    startCy: number
    pinchDist?: number
    pinchCenter?: Point
    pinchSpan?: Point
    startScale?: number
    tracing?: boolean
  }>({ active: false, startX: 0, startY: 0, startCx: 0, startCy: 0 })

  const pointersRef = useRef<Map<number, Point>>(new Map())
  const previousRevealKey = useRef<string>(undefined)
  const hasCamera = viewOffset !== null

  // Curve entry stays independent of sampling and camera changes.
  useLayoutEffect(() => {
    const alreadyShown = previousRevealKey.current === animateKey
    previousRevealKey.current = animateKey
    if (!animateKey || alreadyShown || hasCamera || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setReveal(1)
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 520
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - t) ** 3
      setReveal(eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    setReveal(0.02)
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [animateKey, hasCamera])

  // ResizeObserver for crisp HiDPI redraws
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const baseBounds = useMemo(() => {
    if (fixedBounds) return fixedBounds
    const pts: Point[] = []
    for (const s of framingSeries) {
      for (const seg of s.segments) {
        for (const p of seg) pts.push(p)
      }
    }
    if (unitCircle) pts.push({ x: -1, y: -1 }, { x: 1, y: 1 })
    for (const m of markers) pts.push({ x: m.x, y: m.y })
    for (const d of distributions) {
      pts.push({ x: d.time, y: 0 }, { x: d.time, y: d.weight })
    }
    const bounds = computeRobustBounds(pts, { padRatio: 0.12, minSpan: 0.5, clampY: logX ? Infinity : 36 })
    if (initialXRange) [bounds.minX, bounds.maxX] = initialXRange
    if (initialYRange) [bounds.minY, bounds.maxY] = initialYRange
    return bounds
  }, [framingSeries, markers, distributions, fixedBounds, initialXRange, initialYRange, unitCircle, logX])

  const activeBounds = useMemo(() => {
    const plotW = Math.max(20, size.width - pad.left - pad.right)
    const plotH = Math.max(20, size.height - pad.top - pad.bottom)
    let b = aspectEqual ? fitAspectBounds(baseBounds, plotW, plotH) : baseBounds
    if (viewOffset) {
      const halfX = viewOffset.spanX / (2 * viewOffset.scale)
      const halfY = viewOffset.spanY / (2 * viewOffset.scale)
      b = {
        minX: viewOffset.cx - halfX,
        maxX: viewOffset.cx + halfX,
        minY: viewOffset.cy - halfY,
        maxY: viewOffset.cy + halfY,
      }
    }
    return b
  }, [baseBounds, aspectEqual, viewOffset, size, pad])

  const resample = useEffectEvent((window: PlotWindow) => onVisibleXRangeChange?.(window))
  const dynamic = !!onVisibleXRangeChange
  useEffect(() => {
    if (!dynamic) return
    const window: PlotWindow = {
      visibleX: [activeBounds.minX, activeBounds.maxX],
      yBounds: [activeBounds.minY, activeBounds.maxY],
      width: Math.max(20, Math.round(size.width - pad.left - pad.right)),
      gesture: hasCamera,
      extendParameterDomain: hasCamera,
    }
    const frame = requestAnimationFrame(() => resample(window))
    const timer = hasCamera ? setTimeout(() => resample({ ...window, gesture: false }), 100) : undefined
    return () => { cancelAnimationFrame(frame); clearTimeout(timer) }
  }, [dynamic, viewKey, hasCamera, activeBounds.minX, activeBounds.maxX, activeBounds.minY, activeBounds.maxY, size.width, pad])

  const tf = useMemo(() => createPlotTransform(activeBounds, size.width, size.height, pad), [activeBounds, size, pad])
  const primary = series.find(s => s.style !== 'points' && s.segments.length) ?? series[0]
  const nearest = (point: Point, radius: number) => {
    let best: { sample: CurvePoint; x: number; y: number } | null = null
    let distance = radius * radius
    for (const segment of primary?.segments ?? EMPTY) {
      for (let i = 0; i < segment.length; i++) {
        const end = segment[i]
        const start = i && primary.style !== 'points' ? segment[i - 1] : end
        const ax = tf.toPxX(start.x), ay = tf.toPxY(start.y)
        const dx = tf.toPxX(end.x) - ax, dy = tf.toPxY(end.y) - ay
        const lengthSquared = dx * dx + dy * dy
        const t = lengthSquared ? Math.max(0, Math.min(1, ((point.x - ax) * dx + (point.y - ay) * dy) / lengthSquared)) : 0
        const x = ax + t * dx, y = ay + t * dy
        if (x < pad.left || x > pad.left + tf.plotW || y < pad.top || y > pad.top + tf.plotH) continue
        const d = (point.x - x) ** 2 + (point.y - y) ** 2
        if (!(d < distance)) continue
        const sample: CurvePoint = { x: (1 - t) * start.x + t * end.x, y: (1 - t) * start.y + t * end.y }
        for (const key of ['r', 't', 'theta'] as const) {
          if (start[key] !== undefined && end[key] !== undefined) sample[key] = start[key] + t * (end[key] - start[key])
        }
        best = { sample, x, y }
        distance = d
      }
    }
    return best
  }
  const snap = pointer ? nearest(pointer, pointer.radius) : null
  const readings: [string, string][] = []
  if (snap) {
    const p = snap.sample
    readings.push([logX ? 'ω' : xLabel, formatTick(logX ? 10 ** p.x : p.x, (activeBounds.maxX - activeBounds.minX) / tf.plotW * (logX ? 10 ** p.x : 1)) + (logX ? ' rad/s' : '')],
      [yLabel, formatTick(p.y, (activeBounds.maxY - activeBounds.minY) / tf.plotH)])
    if (p.theta !== undefined && p.r !== undefined)
      readings.push(['θ', formatTick(p.theta) + ' rad'], ['r', formatTick(p.r)])
    else if (p.t !== undefined) readings.push(['t', formatTick(p.t)])
  }

  const minScale = onVisibleXRangeChange ? 1e-4 : 0.15
  const maxScale = onVisibleXRangeChange ? 1e7 : 40
  const cameraSpan = {
    spanX: viewOffset?.spanX ?? activeBounds.maxX - activeBounds.minX,
    spanY: viewOffset?.spanY ?? activeBounds.maxY - activeBounds.minY,
  }
  const zoomBy = (factor: number, anchor?: Point) => {
    setViewOffset((prev) => {
      const cx = prev ? prev.cx : (activeBounds.minX + activeBounds.maxX) / 2
      const cy = prev ? prev.cy : (activeBounds.minY + activeBounds.maxY) / 2
      const previousScale = prev?.scale ?? 1
      const scale = Math.max(minScale, Math.min(maxScale, previousScale * factor))
      const ratio = previousScale / scale
      return anchor
        ? { ...cameraSpan, cx: anchor.x + (cx - anchor.x) * ratio, cy: anchor.y + (cy - anchor.y) * ratio, scale }
        : { ...cameraSpan, cx, cy, scale }
    })
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const setup = setupHiDPICanvas(canvas)
    if (!setup) return
    const { ctx, width, height } = setup
    const colors = readCanvasColors(canvas)
    drawGridAndAxes(ctx, activeBounds, tf, width, height, colors, { xLabel, yLabel, logX })

    ctx.save()
    ctx.beginPath()
    ctx.rect(pad.left, pad.top, tf.plotW, tf.plotH)
    ctx.clip()

    underlay?.(ctx, tf, colors)

    if (unitCircle) {
      ctx.save()
      ctx.strokeStyle = colors.label
      ctx.globalAlpha = 0.7
      ctx.setLineDash([4, 5])
      ctx.beginPath()
      ctx.ellipse(tf.toPxX(0), tf.toPxY(0), Math.abs(tf.toPxX(1) - tf.toPxX(0)),
        Math.abs(tf.toPxY(1) - tf.toPxY(0)), 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    // Polar concentric guide circles if requested
    if (polarGuides) {
      const maxR = Math.hypot(
        Math.max(Math.abs(activeBounds.minX), Math.abs(activeBounds.maxX)),
        Math.max(Math.abs(activeBounds.minY), Math.abs(activeBounds.maxY)),
      )
      const cx0 = tf.toPxX(0)
      const cy0 = tf.toPxY(0)
      ctx.save()
      ctx.strokeStyle = colors.gridMajor
      ctx.setLineDash([3, 4])
      ctx.lineWidth = 1
      const stepR = Math.max(0.5, Math.round((maxR / 4) * 2) / 2)
      for (let r = stepR; r <= maxR; r += stepR) {
        const rx = Math.abs(tf.toPxX(r) - cx0)
        const ry = Math.abs(tf.toPxY(r) - cy0)
        ctx.beginPath()
        ctx.ellipse(cx0, cy0, rx, ry, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.restore()
    }

    // Reference lines
    for (const ref of referenceLines) {
      ctx.save()
      ctx.strokeStyle = ref.color ?? colors[ref.tone ?? 'label']
      ctx.lineWidth = 1.2
      if (ref.dashed !== false) ctx.setLineDash([5, 5])
      ctx.beginPath()
      if (ref.axis === 'x') {
        const px = tf.toPxX(ref.value)
        ctx.moveTo(px, pad.top)
        ctx.lineTo(px, pad.top + tf.plotH)
      } else {
        const py = tf.toPxY(ref.value)
        ctx.moveTo(pad.left, py)
        ctx.lineTo(pad.left + tf.plotW, py)
      }
      ctx.stroke()
      if (ref.label) {
        ctx.setLineDash([])
        ctx.fillStyle = ref.color ?? colors[ref.tone ?? 'label']
        ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif'
        if (ref.axis === 'x') {
          const px = tf.toPxX(ref.value)
          const labelWidth = ctx.measureText(ref.label).width
          if (px >= pad.left && px <= pad.left + tf.plotW)
            ctx.fillText(ref.label, Math.max(pad.left + 2, Math.min(px + 4, pad.left + tf.plotW - labelWidth - 2)), pad.top + 12)
        } else {
          ctx.fillText(ref.label, pad.left + 8, tf.toPxY(ref.value) - 6)
        }
      }
      ctx.restore()
    }

    // Series curves
    series.forEach((s, idx) => {
      const color = colors.palette[idx % colors.palette.length]
      const totalPts = s.segments.reduce((acc, seg) => acc + seg.length, 0)
      let budget = Math.max(1, Math.floor(totalPts * reveal))
      let lastDrawn: Point | null = null

      if (s.style === 'points') {
        ctx.fillStyle = color
        for (const seg of s.segments) {
          for (const p of seg) {
            if (budget-- <= 0) break
            const px = tf.toPxX(p.x)
            const py = tf.toPxY(p.y)
            ctx.beginPath()
            ctx.arc(px, py, compact ? 2.4 : 3.2, 0, Math.PI * 2)
            ctx.fill()
            lastDrawn = { x: px, y: py }
          }
        }
      } else {
        ctx.save()
        ctx.strokeStyle = color
        ctx.lineWidth = idx === 0 ? (compact ? 2.1 : 2.6) : compact ? 1.6 : 1.9
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        if (idx === 0 && theme !== 'light') {
          ctx.shadowColor = color
          ctx.shadowBlur = 7
        }
        for (const seg of s.segments) {
          if (budget <= 0) break
          if (!seg.length) continue
          const count = Math.min(seg.length, budget)
          budget -= count
          if (count === 1) {
            const px = tf.toPxX(seg[0].x)
            const py = tf.toPxY(seg[0].y)
            ctx.fillStyle = color
            ctx.beginPath()
            ctx.arc(px, py, 2.5, 0, Math.PI * 2)
            ctx.fill()
            lastDrawn = { x: px, y: py }
            continue
          }
          ctx.beginPath()
          lastDrawn = traceCurve(ctx, tf, activeBounds, seg, count)
          ctx.stroke()
          if (fillToAxis && idx === 0) {
            ctx.save()
            ctx.shadowBlur = 0
            ctx.lineTo(tf.toPxX(seg[count - 1].x), tf.toPxY(0))
            ctx.lineTo(tf.toPxX(seg[0].x), tf.toPxY(0))
            ctx.closePath()
            const wash = ctx.createLinearGradient(0, pad.top, 0, pad.top + tf.plotH)
            wash.addColorStop(0, color + '24')
            wash.addColorStop(1, color + '02')
            ctx.fillStyle = wash
            ctx.fill()
            ctx.restore()
          }
          if (directions === 'all' || (directions === 'primary' && idx === 0))
            drawDirectionArrows(ctx, count === seg.length ? seg : seg.slice(0, count), tf, color)
        }
        ctx.restore()

        // Glowing tracer head while curve is animating in
        if (reveal < 0.99 && lastDrawn) {
          ctx.save()
          ctx.fillStyle = '#ffffff'
          ctx.shadowColor = color
          ctx.shadowBlur = 12
          ctx.beginPath()
          ctx.arc(lastDrawn.x, lastDrawn.y, 4, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
      }
    })

    // Dirac impulse distributions
    for (const d of distributions) {
      const px = tf.toPxX(d.time)
      const py0 = tf.toPxY(0)
      const py1 = tf.toPxY(d.weight)
      drawArrow(ctx, px, py0, px, py1, colors.danger, 2.4, 9)
      ctx.fillStyle = colors.danger
      ctx.font = '700 11px "Cascadia Code", monospace'
      const sym = d.order === 0 ? 'δ' : `δ${"'".repeat(d.order)}`
      ctx.fillText(`${formatTick(d.weight)}${sym}(t-${formatTick(d.time)})`, px + 6, py1)
    }

    // Markers (poles, zeros, extrema, crossover points)
    for (const m of markers) {
      if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) continue
      const px = tf.toPxX(m.x)
      const py = tf.toPxY(m.y)
      const c = m.color ?? colors[m.tone ?? 'amber']
      ctx.save()
      ctx.strokeStyle = c
      ctx.fillStyle = c
      if (m.dropToAxis) {
        ctx.save()
        ctx.globalAlpha = 0.72
        ctx.lineWidth = 1
        ctx.setLineDash([3, 3])
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(px, tf.toPxY(0))
        ctx.stroke()
        ctx.restore()
      }
      ctx.lineWidth = m.emphasis ? 3 : 2.2
      if (m.emphasis) {
        ctx.shadowColor = c
        ctx.shadowBlur = 8
        ctx.beginPath()
        ctx.arc(px, py, 8, 0, Math.PI * 2)
        ctx.fillStyle = colors.bg
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = c
      }
      if (m.shape === 'cross') {
        const r = 5.5
        ctx.beginPath()
        ctx.moveTo(px - r, py - r)
        ctx.lineTo(px + r, py + r)
        ctx.moveTo(px + r, py - r)
        ctx.lineTo(px - r, py + r)
        ctx.stroke()
      } else if (m.shape === 'ring') {
        ctx.beginPath()
        ctx.arc(px, py, 5.5, 0, Math.PI * 2)
        ctx.stroke()
      } else if (m.shape === 'diamond') {
        const r = 5.5
        ctx.beginPath()
        ctx.moveTo(px, py - r)
        ctx.lineTo(px + r, py)
        ctx.lineTo(px, py + r)
        ctx.lineTo(px - r, py)
        ctx.closePath()
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.arc(px, py, 4.5, 0, Math.PI * 2)
        ctx.fill()
      }
      if (m.label) {
        ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'
        const w = ctx.measureText(m.label).width
        ctx.shadowBlur = 0
        const textX = Math.max(pad.left + 3, Math.min(px + 9, width - pad.right - w - 2))
        const textY = Math.max(pad.top + 13, py - 8)
        ctx.strokeStyle = colors.bg
        ctx.lineWidth = 3
        ctx.strokeText(m.label, textX, textY)
        ctx.fillText(m.label, textX, textY)
      }
      ctx.restore()
    }

    ctx.restore()
  }, [series, distributions, markers, referenceLines, activeBounds, tf, pad, reveal, xLabel, yLabel,
    logX, polarGuides, compact, theme, underlay, unitCircle, directions, fillToAxis])

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.setPointerCapture(e.pointerId)
    const rect = canvas.getBoundingClientRect()
    const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    const radius = e.pointerType === 'touch' ? 32 : 21
    setPointer({ ...pt, radius })
    pointersRef.current.set(e.pointerId, pt)

    const cx = viewOffset ? viewOffset.cx : (activeBounds.minX + activeBounds.maxX) / 2
    const cy = viewOffset ? viewOffset.cy : (activeBounds.minY + activeBounds.maxY) / 2
    const scale = viewOffset?.scale ?? 1

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values())
      setPointer(null)
      dragRef.current = {
        active: true,
        startX: (p1.x + p2.x) / 2,
        startY: (p1.y + p2.y) / 2,
        startCx: cx,
        startCy: cy,
        pinchDist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        pinchCenter: { x: tf.toWorldX((p1.x + p2.x) / 2), y: tf.toWorldY((p1.y + p2.y) / 2) },
        pinchSpan: { x: activeBounds.maxX - activeBounds.minX, y: activeBounds.maxY - activeBounds.minY },
        startScale: scale,
      }
    } else {
      dragRef.current = {
        active: true,
        tracing: e.pointerType === 'touch' && !!nearest(pt, radius),
        startX: pt.x,
        startY: pt.y,
        startCx: cx,
        startCy: cy,
      }
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    if (!dragRef.current.active || dragRef.current.tracing) {
      setPointer({ ...pt, radius: e.pointerType === 'touch' ? 32 : 21 })
      if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, pt)
      return
    }
    pointersRef.current.set(e.pointerId, pt)

    const { pinchDist, startScale, pinchCenter, pinchSpan } = dragRef.current
    if (pointersRef.current.size === 2 && pinchDist && startScale && pinchCenter && pinchSpan) {
      const [p1, p2] = Array.from(pointersRef.current.values())
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y)
      const scale = Math.max(minScale, Math.min(maxScale, startScale * dist / Math.max(1, pinchDist)))
      const ratio = startScale / scale
      setViewOffset({
        ...cameraSpan,
        cx: pinchCenter.x - (((p1.x + p2.x) / 2 - pad.left) / tf.plotW - 0.5) * pinchSpan.x * ratio,
        cy: pinchCenter.y + (((p1.y + p2.y) / 2 - pad.top) / tf.plotH - 0.5) * pinchSpan.y * ratio,
        scale,
      })
      return
    }

    const dxPx = pt.x - dragRef.current.startX
    const dyPx = pt.y - dragRef.current.startY
    if (Math.hypot(dxPx, dyPx) < 3) return
    setPointer(null)
    const worldDx = (dxPx / tf.plotW) * (activeBounds.maxX - activeBounds.minX)
    const worldDy = (dyPx / tf.plotH) * (activeBounds.maxY - activeBounds.minY)
    setViewOffset((prev) => ({
      ...cameraSpan,
      cx: dragRef.current.startCx - worldDx,
      cy: dragRef.current.startCy + worldDy,
      scale: prev?.scale ?? 1,
    }))
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId)
    const remaining = [...pointersRef.current.values()][0]
    if (remaining) {
      dragRef.current = { active: true, startX: remaining.x, startY: remaining.y,
        startCx: (activeBounds.minX + activeBounds.maxX) / 2, startCy: (activeBounds.minY + activeBounds.maxY) / 2 }
    } else dragRef.current.active = false
  }

  const wheel = useEffectEvent((event: WheelEvent) => {
    if (compact && !event.ctrlKey) return
    event.preventDefault()
    setPointer(null)
    const rect = canvasRef.current!.getBoundingClientRect()
    zoomBy(event.deltaY < 0 ? 1.18 : 1 / 1.18, {
      x: tf.toWorldX(event.clientX - rect.left),
      y: tf.toWorldY(event.clientY - rect.top),
    })
  })
  useEffect(() => {
    const el = canvasRef.current
    const listen = (event: WheelEvent) => wheel(event)
    el?.addEventListener('wheel', listen, { passive: false })
    return () => el?.removeEventListener('wheel', listen)
  }, [])

  const axisX = Math.min(pad.left + tf.plotW, Math.max(pad.left, tf.toPxX(0)))
  const axisY = Math.min(pad.top + tf.plotH, Math.max(pad.top, tf.toPxY(0)))
  return (
    <div className={`plot-frame ${compact ? 'compact' : ''}`}>
      {!compact && (
        <div className="plot-tools">
          <div className="plot-series">
            {showSeriesLegend && series.map((s, idx) => (
              <span key={s.label + idx} className="legend-item">
                <i className="legend-swatch" style={{ background: `var(--plot-${idx % 6 + 1})` }} />{s.label}
              </span>
            ))}
            {annotations}
          </div>
          <div className="plot-tool-buttons">
            <button type="button" className="hud-btn" onClick={() => zoomBy(1.3)} title="放大"><ZoomIn size={14} /></button>
            <button type="button" className="hud-btn" onClick={() => zoomBy(1 / 1.3)} title="缩小"><ZoomOut size={14} /></button>
            <button type="button" className="hud-btn" onClick={() => {
              setViewOffset(null)
              onVisibleXRangeChange?.(null)
            }} title="复位视图"><RotateCcw size={14} /></button>
          </div>
        </div>
      )}
      <div ref={containerRef} className="viewport-canvas-area plot-surface">
        <canvas ref={canvasRef} className="interactive-canvas" aria-label={series[0]?.label ?? '坐标图'}
          onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}
          onPointerCancel={e => { handlePointerUp(e); setPointer(null) }}
          onPointerLeave={e => { if (e.pointerType === 'mouse' && !dragRef.current.active) setPointer(null) }}
        />
        {flow && <TrajectoryOverlay paths={flow} transform={tf} theme={theme} />}
        <div className="pole-overlay" style={{ inset: `${pad.top}px ${pad.right}px ${pad.bottom}px ${pad.left}px` }}>
          {markers.map((m, i) => m.pulse && <i key={i} className="pole-pulse" style={{
            left: tf.toPxX(m.x) - pad.left, top: tf.toPxY(m.y) - pad.top,
            color: m.tone === 'danger' ? 'var(--accent-danger)' : 'var(--plot-1)',
          }} />)}
        </div>
        {snap && (
          <div className="snap-overlay">
            <i className="snap-guide" style={{ left: Math.min(snap.x, axisX), top: snap.y, width: Math.abs(snap.x - axisX), height: 1 }} />
            <i className="snap-guide" style={{ left: snap.x, top: Math.min(snap.y, axisY), height: Math.abs(snap.y - axisY), width: 1 }} />
            <i className="snap-ring" style={{ left: snap.x, top: snap.y }} />
            <dl className="snap-tooltip" style={{
              left: Math.max(4, Math.min(size.width - 136, snap.x + 146 < size.width ? snap.x + 13 : snap.x - 145)),
              top: Math.max(4, Math.min(size.height - 16 - readings.length * 19, snap.y - 19)),
            }}>
              {readings.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </div>
        )}
      </div>
    </div>
  )
}
