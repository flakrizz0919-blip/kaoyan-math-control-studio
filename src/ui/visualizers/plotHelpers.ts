import type { Complex, Point, SubjectId } from '../../types'

export const SUBJECT_COLORS: Record<SubjectId, string> = {
  'math2-calculus': 'var(--accent-calculus)',
  'math2-linalg': 'var(--accent-linalg)',
  'auto-control': 'var(--accent-auto)',
  'linear-control': 'var(--accent-linear)',
}

export const SUBJECT_SHORT: Record<SubjectId, string> = {
  'math2-calculus': '数二·高数',
  'math2-linalg': '数二·线代',
  'auto-control': '经典自控',
  'linear-control': '现代线控',
}

export interface ViewportBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

export interface CanvasColors {
  bg: string
  gridMinor: string
  gridMajor: string
  axis: string
  label: string
  text: string
  accent: string
  palette: string[]
  danger: string
  green: string
  amber: string
  violet: string
  blue: string
}

export function readCanvasColors(el: HTMLElement | null): CanvasColors {
  const styles = el ? getComputedStyle(el) : getComputedStyle(document.documentElement)
  const get = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback
  return {
    bg: get('--bg-canvas', '#071017'),
    gridMinor: get('--grid-minor', 'rgba(148,184,210,0.06)'),
    gridMajor: get('--grid-major', 'rgba(148,184,210,0.14)'),
    axis: get('--axis-line', 'rgba(203,224,240,0.42)'),
    label: get('--axis-label', '#8aa3b8'),
    text: get('--text-primary', '#eef6fc'),
    accent: get('--plot-1', '#38bdf8'),
    palette: ['#38bdf8', '#fbbf24', '#a78bfa', '#34d399', '#fb7185', '#82aaff']
      .map((fallback, i) => get('--plot-' + (i + 1), fallback)),
    danger: get('--accent-danger', '#fb7185'),
    green: get('--accent-auto', '#34d399'),
    amber: get('--accent-linear', '#fbbf24'),
    violet: get('--accent-linalg', '#a78bfa'),
    blue: get('--accent-calculus', '#38bdf8'),
  }
}

export function setupHiDPICanvas(canvas: HTMLCanvasElement): {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
} | null {
  const rect = canvas.getBoundingClientRect()
  const width = Math.max(1, Math.floor(rect.width))
  const height = Math.max(1, Math.floor(rect.height))
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
  const targetW = Math.floor(width * dpr)
  const targetH = Math.floor(height * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  if (rect.width < 1 || rect.height < 1) return null
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { ctx, width, height }
}

export function niceStep(range: number, targetTicks = 7): number {
  if (!Number.isFinite(range) || range <= 0) return 1
  const rough = range / targetTicks
  const pow = 10 ** Math.floor(Math.log10(rough))
  const norm = rough / pow
  const nice = norm <= 1.5 ? 1 : norm <= 3.5 ? 2 : norm <= 7.5 ? 5 : 10
  return nice * pow
}

export function formatTick(v: number, resolution?: number): string {
  if (v === 0) return '0'
  if (resolution && Number.isFinite(resolution)) {
    const digits = Math.min(15, Math.max(2, 2 + Math.floor(Math.log10(Math.abs(v))) - Math.floor(Math.log10(resolution))))
    return Number(v.toPrecision(digits)).toString()
  }
  if (Math.abs(v) >= 1e4 || Math.abs(v) < 1e-3) return v.toExponential(1)
  return Number(v.toPrecision(4)).toString()
}

function axisTicks(min: number, max: number, step: number) {
  if (!(step > 0) || !Number.isFinite(min / step) || !Number.isFinite(max / step)) return []
  const first = Math.ceil(min / step - 1e-9)
  const last = Math.floor(max / step + 1e-9)
  return Array.from({ length: Math.min(256, Math.max(0, last - first + 1)) }, (_, i) => (first + i) * step)
}

export function computeRobustBounds(
  points: Point[],
  options: { aspectEqual?: boolean; padRatio?: number; minSpan?: number; clampY?: number } = {},
): ViewportBounds {
  const { padRatio = 0.12, minSpan = 1, clampY = 40 } = options
  const finite = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  if (!finite.length) return { minX: -5, maxX: 5, minY: -5, maxY: 5 }

  let minX = Infinity,
    maxX = -Infinity
  const ys: number[] = []
  for (const p of finite) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    ys.push(p.y)
  }
  ys.sort((a, b) => a - b)

  // Percentile clip extreme pole spikes (e.g. tan x, 1/x, e^(1/x)) so main structure stays crystal clear
  const qLo = ys[Math.floor(ys.length * 0.02)] ?? ys[0]
  const qHi = ys[Math.ceil(ys.length * 0.98) - 1] ?? ys[ys.length - 1]
  const rawMinY = ys[0]
  const rawMaxY = ys[ys.length - 1]
  let minY = Math.abs(rawMinY) > clampY ? Math.max(-clampY, qLo) : rawMinY
  let maxY = Math.abs(rawMaxY) > clampY ? Math.min(clampY, qHi) : rawMaxY

  if (minY > maxY) [minY, maxY] = [qLo, qHi]

  if (maxX - minX < minSpan) {
    const cx = (minX + maxX) / 2
    minX = cx - minSpan / 2
    maxX = cx + minSpan / 2
  }
  if (maxY - minY < minSpan) {
    const cy = (minY + maxY) / 2
    minY = cy - minSpan / 2
    maxY = cy + minSpan / 2
  }
  const dx = (maxX - minX) * padRatio
  const dy = (maxY - minY) * padRatio
  return { minX: minX - dx, maxX: maxX + dx, minY: minY - dy, maxY: maxY + dy }
}

export function fitAspectBounds(bounds: ViewportBounds, width: number, height: number): ViewportBounds {
  const spanX = bounds.maxX - bounds.minX
  const spanY = bounds.maxY - bounds.minY
  const aspect = width / Math.max(1, height)
  const cx = (bounds.minX + bounds.maxX) / 2
  const cy = (bounds.minY + bounds.maxY) / 2
  if (spanX / spanY < aspect) {
    const halfX = (spanY * aspect) / 2
    return { minX: cx - halfX, maxX: cx + halfX, minY: bounds.minY, maxY: bounds.maxY }
  }
  const halfY = spanX / aspect / 2
  return { minX: bounds.minX, maxX: bounds.maxX, minY: cy - halfY, maxY: cy + halfY }
}

export interface PlotTransform {
  toPxX: (x: number) => number
  toPxY: (y: number) => number
  toWorldX: (px: number) => number
  toWorldY: (py: number) => number
  pad: { top: number; right: number; bottom: number; left: number }
  plotW: number
  plotH: number
}

export function createPlotTransform(
  bounds: ViewportBounds,
  width: number,
  height: number,
  pad = { top: 24, right: 20, bottom: 32, left: 48 },
): PlotTransform {
  const plotW = Math.max(10, width - pad.left - pad.right)
  const plotH = Math.max(10, height - pad.top - pad.bottom)
  const spanX = bounds.maxX - bounds.minX || 1
  const spanY = bounds.maxY - bounds.minY || 1
  return {
    toPxX: (x) => pad.left + ((x - bounds.minX) / spanX) * plotW,
    toPxY: (y) => pad.top + ((bounds.maxY - y) / spanY) * plotH,
    toWorldX: (px) => bounds.minX + ((px - pad.left) / plotW) * spanX,
    toWorldY: (py) => bounds.maxY - ((py - pad.top) / plotH) * spanY,
    pad,
    plotW,
    plotH,
  }
}

/** Canvas paths use float coordinates internally. Keep far-offscreen ordinates
 * bounded, interpolating the crossing so the visible part of a steep line is exact. */
export function traceCurve(
  ctx: CanvasRenderingContext2D, tf: PlotTransform, bounds: ViewportBounds, points: Point[], count: number,
) {
  const margin = 64 * (bounds.maxY - bounds.minY)
  const low = bounds.minY - margin, high = bounds.maxY + margin
  const bounded = (y: number) => Math.max(low, Math.min(high, y))
  let previous = points[0]
  let y = bounded(previous.y)
  let px = tf.toPxX(previous.x), py = tf.toPxY(y)
  ctx.moveTo(px, py)
  for (let i = 1; i < count; i++) {
    const point = points[i]
    const nextY = bounded(point.y)
    if (nextY !== y && (previous.y !== y || point.y !== nextY)) {
      const scale = Math.max(1, Math.abs(point.y), Math.abs(previous.y))
      const difference = point.y / scale - previous.y / scale
      const crossing = (edge: number) => {
        const t = (edge / scale - previous.y / scale) / difference
        ctx.lineTo(tf.toPxX(previous.x + (point.x - previous.x) * t), tf.toPxY(edge))
      }
      if (previous.y !== y) crossing(y)
      if (point.y !== nextY) crossing(nextY)
    }
    px = tf.toPxX(point.x)
    py = tf.toPxY(nextY)
    ctx.lineTo(px, py)
    previous = point
    y = nextY
  }
  return { x: px, y: py }
}

export function drawGridAndAxes(
  ctx: CanvasRenderingContext2D,
  bounds: ViewportBounds,
  tf: PlotTransform,
  width: number,
  height: number,
  colors: CanvasColors,
  options: { xLabel?: string; yLabel?: string; logX?: boolean } = {},
) {
  ctx.save()
  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, width, height)

  const { pad, plotW, plotH } = tf
  ctx.save()
  ctx.beginPath()
  ctx.rect(pad.left, pad.top, plotW, plotH)
  ctx.clip()

  const stepX = niceStep(bounds.maxX - bounds.minX, Math.max(4, Math.floor(plotW / 85)))
  const stepY = niceStep(bounds.maxY - bounds.minY, Math.max(4, Math.floor(plotH / 65)))

  // Minor grid
  ctx.strokeStyle = colors.gridMinor
  ctx.lineWidth = 1
  ctx.beginPath()
  for (const x of axisTicks(bounds.minX, bounds.maxX, stepX / 2)) {
    const px = tf.toPxX(x)
    ctx.moveTo(px, pad.top)
    ctx.lineTo(px, pad.top + plotH)
  }
  for (const y of axisTicks(bounds.minY, bounds.maxY, stepY / 2)) {
    const py = tf.toPxY(y)
    ctx.moveTo(pad.left, py)
    ctx.lineTo(pad.left + plotW, py)
  }
  ctx.stroke()

  // Major grid
  ctx.strokeStyle = colors.gridMajor
  ctx.beginPath()
  const ticksX = axisTicks(bounds.minX, bounds.maxX, stepX)
  for (const x of ticksX) {
    const px = tf.toPxX(x)
    ctx.moveTo(px, pad.top)
    ctx.lineTo(px, pad.top + plotH)
  }
  const ticksY = axisTicks(bounds.minY, bounds.maxY, stepY)
  for (const y of ticksY) {
    const py = tf.toPxY(y)
    ctx.moveTo(pad.left, py)
    ctx.lineTo(pad.left + plotW, py)
  }
  ctx.stroke()

  // Main coordinate axes (x=0, y=0)
  ctx.strokeStyle = colors.axis
  ctx.lineWidth = 1.4
  ctx.beginPath()
  if (bounds.minX <= 0 && bounds.maxX >= 0) {
    const px0 = tf.toPxX(0)
    ctx.moveTo(px0, pad.top)
    ctx.lineTo(px0, pad.top + plotH)
  }
  if (bounds.minY <= 0 && bounds.maxY >= 0) {
    const py0 = tf.toPxY(0)
    ctx.moveTo(pad.left, py0)
    ctx.lineTo(pad.left + plotW, py0)
  }
  ctx.stroke()
  ctx.restore()

  // Border frame
  ctx.strokeStyle = colors.gridMajor
  ctx.lineWidth = 1
  ctx.strokeRect(pad.left, pad.top, plotW, plotH)

  // Tick labels
  ctx.fillStyle = colors.label
  ctx.font = '11px "Cascadia Code", Consolas, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const x of ticksX) {
    const px = tf.toPxX(x)
    if (px < pad.left - 2 || px > pad.left + plotW + 2) continue
    const label = options.logX ? `10^${formatTick(x, stepX)}` : formatTick(x, stepX)
    ctx.fillText(label, px, pad.top + plotH + 6)
  }
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (const y of ticksY) {
    const py = tf.toPxY(y)
    if (py < pad.top - 2 || py > pad.top + plotH + 2) continue
    ctx.fillText(formatTick(y, stepY), pad.left - 7, py)
  }

  // Keep axis captions in their own margin, clear of the tick numerals.
  ctx.fillStyle = colors.text
  ctx.font = '600 11px Consolas, "Microsoft YaHei UI", monospace'
  ctx.textBaseline = 'top'
  if (options.xLabel) {
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.fillText(options.xLabel, width - pad.right, height - 1)
  }
  if (options.yLabel) {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(options.yLabel, pad.left, 3)
  }
  ctx.restore()
}

/** Space arrowheads by visible arc length so dense, slow-moving samples do not pile up. */
export function drawDirectionArrows(
  ctx: CanvasRenderingContext2D, segment: Point[], tf: PlotTransform, color: string,
) {
  let distance = 0
  let next = 28
  for (let i = 1; i < segment.length; i++) {
    const a = segment[i - 1], b = segment[i]
    const x = tf.toPxX(b.x), y = tf.toPxY(b.y)
    if (x < tf.pad.left || x > tf.pad.left + tf.plotW || y < tf.pad.top || y > tf.pad.top + tf.plotH) continue
    const dx = x - tf.toPxX(a.x), dy = y - tf.toPxY(a.y)
    const length = Math.hypot(dx, dy)
    if (!Number.isFinite(length) || length < 0.01) continue
    distance += length
    if (distance < next) continue
    drawArrow(ctx, x - 9 * dx / length, y - 9 * dy / length, x, y, color, 1.3, 8)
    next = distance + 96
  }
}

export function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2,
  headLen = 8,
) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  if (len < 1e-3) return
  const angle = Math.atan2(dy, dx)
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x2, y2)
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6))
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6))
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function formatComplex(z: Complex, precision = 2, significant = false): string {
  const format = (n: number) => significant ? Number(n.toPrecision(precision)) : Math.abs(n) < 1e-9 ? 0 : Number(n.toFixed(precision))
  const re = format(z.re), im = format(z.im)
  if (im === 0) return `${re}`
  const sign = im >= 0 ? '+' : '−'
  return `${re} ${sign} j${Math.abs(im)}`
}
