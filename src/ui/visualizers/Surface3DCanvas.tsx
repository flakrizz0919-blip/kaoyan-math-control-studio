import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import type { Point, Point3, Series, Surface } from '../../types'
import { CartesianCanvas, type PlotMarker } from './CartesianCanvas'
import { formatTick, readCanvasColors, setupHiDPICanvas } from './plotHelpers'

interface ContourLevel {
  level: number
  segments: Point[][]
}

interface Surface3DCanvasProps {
  surfaces: Surface[]
  animateKey?: string
  paths?: Point3[][]
  stationary?: Point3[]
  contours?: ContourLevel[]
  mode?: '3d' | 'contour'
  theme?: 'dark' | 'light'
}

const HEIGHT_STOPS = [
  [32, 91, 156], [25, 160, 176], [108, 212, 173], [244, 203, 116], [230, 112, 112],
]
const HEIGHT_GRADIENT = 'linear-gradient(to top, ' + HEIGHT_STOPS.map(c => 'rgb(' + c.join(',') + ')').join(',') + ')'
function heightColor(t: number, alpha: number): string {
  const c = Math.max(0, Math.min(1, t))
  const stops = HEIGHT_STOPS
  const scaled = c * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(scaled))
  const f = scaled - i
  const r = Math.round(stops[i][0] + (stops[i + 1][0] - stops[i][0]) * f)
  const g = Math.round(stops[i][1] + (stops[i + 1][1] - stops[i][1]) * f)
  const b = Math.round(stops[i][2] + (stops[i + 1][2] - stops[i][2]) * f)
  return `rgba(${r},${g},${b},${alpha})`
}

export function Surface3DCanvas({
  surfaces,
  animateKey,
  paths = [],
  stationary = [],
  contours = [],
  mode = '3d',
  theme,
}: Surface3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 640, height: 420 })
  const [azimuth, setAzimuth] = useState(0.72)
  const [elevation, setElevation] = useState(0.52)
  const [zoom, setZoom] = useState(1)
  const [autoRotate, setAutoRotate] = useState(false)
  const [orbiting, setOrbiting] = useState(false)
  const inertiaFrame = useRef(0)
  const drag = useRef<{ id: number; x: number; y: number; time: number; vx: number; vy: number } | null>(null)
  const clampElevation = (angle: number) => Math.max(-1.25, Math.min(1.45, angle))
  useEffect(() => () => cancelAnimationFrame(inertiaFrame.current), [])

  function release(e: React.PointerEvent<HTMLCanvasElement>) {
    const motion = drag.current
    if (!motion || motion.id !== e.pointerId) return
    drag.current = null
    if (e.type === 'pointercancel' || matchMedia('(prefers-reduced-motion: reduce)').matches) { setOrbiting(false); return }
    const releaseDecay = Math.exp(-Math.max(0, e.timeStamp - motion.time) / 85)
    let vx = motion.vx * releaseDecay, vy = motion.vy * releaseDecay
    if (Math.hypot(vx, vy) < 0.000035) { setOrbiting(false); return }
    let last = performance.now()
    const coast = (now: number) => {
      const dt = Math.max(0, Math.min(40, now - last))
      last = now
      const decay = Math.exp(-dt / 260)
      vx *= decay
      vy *= decay
      setAzimuth(a => a + vx * dt)
      setElevation(a => clampElevation(a + vy * dt))
      if (Math.hypot(vx, vy) > 0.000035) inertiaFrame.current = requestAnimationFrame(coast)
      else setOrbiting(false)
    }
    inertiaFrame.current = requestAnimationFrame(coast)
  }

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) setSize({ width: rect.width, height: rect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [mode])

  useEffect(() => {
    const el = canvasRef.current
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      setZoom(z => Math.max(0.45, Math.min(2.8, z * (e.deltaY < 0 ? 1.12 : 1 / 1.12))))
    }
    el?.addEventListener('wheel', wheel, { passive: false })
    return () => el?.removeEventListener('wheel', wheel)
  }, [mode])

  useEffect(() => {
    if (!autoRotate || mode !== '3d') return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setAzimuth((a) => a + dt * 0.55)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [autoRotate, mode])

  const heightPalette = useMemo(() => Array.from({ length: 256 }, (_, i) =>
    heightColor(i / 255, theme === 'light' ? 0.76 : 0.82)), [theme])

  const extent = useMemo(() => {
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity
    for (const s of surfaces) {
      for (const row of s.rows) {
        for (const p of row) {
          if (!p) continue
          if (p.x < minX) minX = p.x
          if (p.x > maxX) maxX = p.x
          if (p.y < minY) minY = p.y
          if (p.y > maxY) maxY = p.y
          if (p.z < minZ) minZ = p.z
          if (p.z > maxZ) maxZ = p.z
        }
      }
    }
    return { minX, maxX, minY, maxY, minZ, maxZ }
  }, [surfaces])

  // Mesh connectivity and color are invariant under orbit and zoom.
  const mesh = useMemo(() => {
    const vertices: Point3[] = []
    const faces: { a: number; b: number; c: number; d: number; color: number; rowLine: boolean; colLine: boolean }[] = []
    const movingFaces: typeof faces = []
    const axes = ['x', 'y', 'z'] as const
    const tolerance = {
      x: (extent.maxX - extent.minX) * 0.002,
      y: (extent.maxY - extent.minY) * 0.002,
      z: (extent.maxZ - extent.minZ) * 0.002,
    }
    for (const { rows } of surfaces) {
      const indices = rows.map(row => row.map(p => p ? vertices.push(p) - 1 : -1))
      const gridInterval = Math.max(1, Math.round(rows.length / 24))
      const cell = (i: number, j: number, w: number, h: number) => {
        const a = indices[j][i], b = indices[j][i + w], c = indices[j + h][i + w], d = indices[j + h][i]
        if (a < 0 || b < 0 || c < 0 || d < 0) return
        const z = (vertices[a].z + vertices[b].z + vertices[c].z + vertices[d].z) / 4
        const fraction = (z - extent.minZ) / (extent.maxZ - extent.minZ || 1)
        return { a, b, c, d, color: Math.round(255 * fraction),
          rowLine: (j + h) % gridInterval === 0, colLine: (i + w) % gridInterval === 0 }
      }
      // During motion, merge only blocks whose complete grid closely follows the corner interpolation.
      const smoothBlock = (i: number, j: number, w: number, h: number, face: typeof faces[number]) => {
        for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
          const p = rows[j + y][i + x]
          if (!p) return false
          const u = x / w, v = y / h
          for (const axis of axes) {
            const top = (1 - u) * vertices[face.a][axis] + u * vertices[face.b][axis]
            const bottom = (1 - u) * vertices[face.d][axis] + u * vertices[face.c][axis]
            if (Math.abs((1 - v) * top + v * bottom - p[axis]) > tolerance[axis]) return false
          }
        }
        return true
      }
      const stride = Math.max(1, Math.round(rows.length / 18))
      for (let j = 0; j + 1 < rows.length; j += stride) {
        for (let i = 0; i + 1 < rows[j].length; i += stride) {
          const w = Math.min(stride, rows[j].length - i - 1), h = Math.min(stride, rows.length - j - 1)
          const block = cell(i, j, w, h)
          const merged = block && smoothBlock(i, j, w, h, block)
          if (merged) movingFaces.push(block)
          for (let y = j; y < j + h; y++) for (let x = i; x < i + w; x++) {
            const face = cell(x, y, 1, 1)
            if (!face) continue
            faces.push(face)
            if (!merged) movingFaces.push(face)
          }
        }
      }
    }
    return { vertices, faces, movingFaces }
  }, [surfaces, extent])

  const contourSeries = useMemo<Series[]>(() => {
    const list: Series[] = contours
      .filter((c) => c.segments.length > 0)
      .map((c) => ({
        label: `z = ${c.level}`,
        segments: c.segments,
      }))
    if (paths.length) {
      list.push({
        label: '约束/路径投影',
        segments: paths.map((path) => path.map((p) => ({ x: p.x, y: p.y }))),
      })
    }
    return list
  }, [contours, paths])

  const contourMarkers = useMemo<PlotMarker[]>(
    () =>
      stationary.map((s) => ({
        x: s.x,
        y: s.y,
        label: `(${s.x.toFixed(1)}, ${s.y.toFixed(1)})`,
        tone: 'danger',
        shape: 'diamond',
      })),
    [stationary],
  )

  useEffect(() => {
    if (mode !== '3d') return
    const canvas = canvasRef.current
    if (!canvas) return
    const setup = setupHiDPICanvas(canvas)
    if (!setup) return
    const { ctx, width, height } = setup
    const colors = readCanvasColors(canvas)

    ctx.fillStyle = colors.bg
    ctx.fillRect(0, 0, width, height)

    const { minX, maxX, minY, maxY, minZ, maxZ } = extent
    if (!Number.isFinite(minZ)) return

    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const cz = (minZ + maxZ) / 2
    const spanXY = Math.max(1, maxX - minX, maxY - minY)
    const spanZ = Math.max(0.5, maxZ - minZ)
    const zScale = Math.min(1.35, Math.max(0.35, (spanXY * 0.65) / spanZ))
    const radius = Math.hypot(maxX - minX, maxY - minY, (maxZ - minZ) * zScale) / 2
    const scale = Math.max(10, Math.min(width - 26, height - 36)) * zoom / (2 * radius || 1)

    const sinA = Math.sin(azimuth), cosA = Math.cos(azimuth)
    const sinE = Math.sin(elevation), cosE = Math.cos(elevation)
    const proj = (p: Point3) => {
      const x = p.x - cx, y = p.y - cy, z = (p.z - cz) * zScale
      const forward = x * cosA + y * sinA
      return {
        x: width / 2 + (-x * sinA + y * cosA) * scale,
        y: height / 2 - (z * cosE - forward * sinE) * scale,
        depth: forward * cosE + z * sinE,
      }
    }

    // The floor projects through the same camera as the mesh.
    const floor = (x: number, y: number) => proj({ x, y, z: minZ })
    const corners = [floor(minX, minY), floor(maxX, minY), floor(maxX, maxY), floor(minX, maxY)]
    ctx.save()
    ctx.fillStyle = colors.accent
    ctx.globalAlpha = 0.055
    ctx.beginPath()
    corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))
    ctx.closePath()
    ctx.fill()
    ctx.globalAlpha = 0.45
    ctx.strokeStyle = colors.axis
    ctx.lineWidth = 0.8
    ctx.beginPath()
    for (let i = 0; i <= 8; i++) {
      const x = minX + (maxX - minX) * i / 8, y = minY + (maxY - minY) * i / 8
      for (const [a, b] of [[floor(x, minY), floor(x, maxY)], [floor(minX, y), floor(maxX, y)]]) {
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
      }
    }
    ctx.stroke()
    ctx.restore()

    // Draw 3D coordinate axes
    const axisExtent = spanXY * 0.58
    const origin = proj({ x: 0, y: 0, z: 0 })
    const axisEnds: [Point3, string, string][] = [
      [{ x: axisExtent, y: 0, z: 0 }, 'x', colors.blue],
      [{ x: 0, y: axisExtent, z: 0 }, 'y', colors.green],
      [{ x: 0, y: 0, z: spanZ * 0.6 }, 'z', colors.amber],
    ]
    for (const [end, label, col] of axisEnds) {
      const pEnd = proj(end)
      ctx.save()
      ctx.strokeStyle = col
      ctx.globalAlpha = 0.72
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(origin.x, origin.y)
      ctx.lineTo(pEnd.x, pEnd.y)
      ctx.stroke()
      ctx.fillStyle = col
      ctx.font = '700 12px "Cascadia Code", monospace'
      ctx.fillText(label, pEnd.x + 5, pEnd.y)
      ctx.restore()
    }

    const projected = mesh.vertices.map(proj)
    const faces = orbiting || autoRotate ? mesh.movingFaces : mesh.faces
    const order = faces.map(face => ({ face, depth:
      projected[face.a].depth + projected[face.b].depth + projected[face.c].depth + projected[face.d].depth }))
    order.sort((a, b) => a.depth - b.depth)
    const gridColor = theme === 'light' ? 'rgba(15,39,56,0.25)' : 'rgba(255,255,255,0.21)'
    ctx.lineWidth = 0.65
    ctx.strokeStyle = gridColor
    for (const { face } of order) {
      const a = projected[face.a], b = projected[face.b], c = projected[face.c], d = projected[face.d]
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.lineTo(c.x, c.y)
      ctx.lineTo(d.x, d.y)
      ctx.closePath()
      ctx.fillStyle = heightPalette[face.color]
      ctx.fill()
      if (face.rowLine || face.colLine) {
        ctx.beginPath()
        if (face.rowLine) { ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y) }
        if (face.colLine) { ctx.moveTo(b.x, b.y); ctx.lineTo(c.x, c.y) }
        ctx.stroke()
      }
    }

    // 3D Overlay paths (Lagrange constraint circle, multivariable limit paths)
    for (const path of paths) {
      if (path.length < 2) continue
      ctx.save()
      ctx.strokeStyle = colors.danger
      ctx.lineWidth = 2.8
      ctx.shadowColor = colors.danger
      ctx.shadowBlur = 8
      ctx.beginPath()
      path.forEach((p, idx) => {
        const q = proj(p)
        if (idx === 0) ctx.moveTo(q.x, q.y)
        else ctx.lineTo(q.x, q.y)
      })
      ctx.stroke()
      ctx.restore()
    }

    // Stationary points
    for (const st of stationary) {
      const q = proj(st)
      ctx.save()
      ctx.fillStyle = colors.amber
      ctx.strokeStyle = colors.bg
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(q.x, q.y, 5.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
  }, [heightPalette, extent, mesh, orbiting, autoRotate, paths, stationary, azimuth, elevation, zoom, size, mode, theme])

  if (mode === 'contour') {
    return (
      <CartesianCanvas
        animateKey={animateKey}
        series={contourSeries}
        markers={contourMarkers}
        xLabel="x"
        yLabel="y"
        aspectEqual
        theme={theme}
      />
    )
  }

  return (
    <div ref={containerRef} className="viewport-canvas-area">
      <canvas
        ref={canvasRef}
        className="interactive-canvas grab"
        onPointerDown={(e) => {
          if (drag.current) return
          cancelAnimationFrame(inertiaFrame.current)
          setAutoRotate(false)
          setOrbiting(false)
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, vx: 0, vy: 0 }
        }}
        onPointerMove={e => {
          const motion = drag.current
          if (!motion || motion.id !== e.pointerId) return
          const dx = (e.clientX - motion.x) * 0.008, dy = (e.clientY - motion.y) * 0.008
          const dt = Math.max(8, e.timeStamp - motion.time)
          const velocity = (last: number, delta: number) => 0.35 * last + 0.65 * Math.max(-0.014, Math.min(0.014, delta / dt))
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp,
            vx: velocity(motion.vx, dx), vy: velocity(motion.vy, dy) }
          setOrbiting(true)
          setAzimuth(a => a + dx)
          setElevation(a => clampElevation(a + dy))
        }}
        onPointerUp={release} onPointerCancel={release}
        onLostPointerCapture={() => { if (drag.current) { drag.current = null; setOrbiting(false) } }}
      />

      {Number.isFinite(extent.minZ) && (
        <div className="height-legend" aria-label="曲面高度色标">
          <span>z<sub>max</sub>　{formatTick(extent.maxZ)}</span>
          <i style={{ background: HEIGHT_GRADIENT }} />
          <span>z<sub>min</sub>　{formatTick(extent.minZ)}</span>
        </div>
      )}
      <div className="canvas-legend">
        <div className="legend-item">拖拽旋转 3D 曲面 · 滚轮缩放</div>
      </div>

      <div className="canvas-overlay-hud">
        <button
          type="button"
          className="hud-btn"
          onClick={() => { cancelAnimationFrame(inertiaFrame.current); setOrbiting(false); setAutoRotate(v => !v) }}
          title={autoRotate ? '暂停旋转' : '自动旋转'}
        >
          {autoRotate ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <button
          type="button"
          className="hud-btn"
          onClick={() => {
            cancelAnimationFrame(inertiaFrame.current)
            setAutoRotate(false)
            setOrbiting(false)
            setAzimuth(0.72)
            setElevation(0.52)
            setZoom(1)
          }}
          title="复位视角"
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  )
}
