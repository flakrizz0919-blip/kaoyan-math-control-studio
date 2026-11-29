import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import type { Complex, Matrix, Point, Point3 } from '../../types'
import { determinant } from '../../engine/linearAlgebra'
import { project3D } from '../../engine/mathEval'
import { RangeControl } from '../components/RangeControl'
import { MatrixCard, formatNum } from '../components/MatrixCard'
import {
  createPlotTransform,
  drawArrow,
  drawGridAndAxes,
  fitAspectBounds,
  formatComplex,
  readCanvasColors,
  setupHiDPICanvas,
} from './plotHelpers'

interface Transform2View {
  kind: 'transform2'
  A: Matrix
  rank: number
  det: number
  lines: Point[][]
  unitSquare: Point[]
  area: number
  orientation: number
}

interface Transform3View {
  kind: 'transform3'
  A: Matrix
  rank: number
  det: number
  volume: number
  orientation: number
  vertices: Point3[]
  edges: Point3[][]
}

interface EigenView {
  kind: 'eigen'
  A: Matrix
  eigen: {
    values: Complex[]
    vectors: Complex[][]
    trace: number
    determinant: number
    diagonalizableOverR: boolean
    geometricMultiplicity: number
  }
  basis: Matrix | null
  diagonal: Matrix | null
  chain: number[] | null
}

interface LinearSystemView {
  kind: 'linearSystem'
  A: Matrix
  b: number[]
  lines: { equation: string; points: Point[] }[]
  cramer: { den: number; numerators: number[]; solution: number[] | null }
  solution: {
    kind: 'none' | 'infinite' | 'unique'
    rank: number
    augmentedRank: number
    particular: number[] | null
    nullspace: number[][]
    reduced: Matrix
  }
}

type AlgebraView = Transform2View | Transform3View | EigenView | LinearSystemView

function lerpMatrix(A: Matrix, t: number): Matrix {
  return A.map((row, i) => row.map((v, j) => (i === j ? 1 : 0) * (1 - t) + v * t))
}

export function LinearAlgebraCanvas({
  view,
  theme,
}: {
  view: AlgebraView
  theme?: 'dark' | 'light'
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 640, height: 400 })
  const [morph, setMorph] = useState(1)
  const playbackPhase = useRef(1)
  const [morphPlaying, setMorphPlaying] = useState(false)
  const [azimuth, setAzimuth] = useState(0.68)
  const [elevation, setElevation] = useState(0.46)
  const dragRef = useRef<{ active: boolean; x: number; y: number; az: number; el: number }>({
    active: false,
    x: 0,
    y: 0,
    az: 0.68,
    el: 0.46,
  })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) setSize({ width: rect.width, height: rect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Smooth I -> A morph playback
  useEffect(() => {
    if (!morphPlaying) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      playbackPhase.current = (playbackPhase.current + Math.min(64, now - last) / 2000) % 2
      last = now
      setMorph((1 - Math.cos(playbackPhase.current * Math.PI)) / 2)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [morphPlaying])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const setup = setupHiDPICanvas(canvas)
    if (!setup) return
    const { ctx, width, height } = setup
    const colors = readCanvasColors(canvas)

    // 3D Transformation Cube Renderer
    if (view.kind === 'transform3') {
      ctx.fillStyle = colors.bg
      ctx.fillRect(0, 0, width, height)

      const M = lerpMatrix(view.A, morph)
      const apply3 = (x: number, y: number, z: number): Point3 => ({
        x: M[0][0] * x + M[0][1] * y + M[0][2] * z,
        y: M[1][0] * x + M[1][1] * y + M[1][2] * z,
        z: M[2][0] * x + M[2][1] * y + M[2][2] * z,
      })
      const scale = Math.min(width, height) * 0.16
      const proj = (p: Point3) => {
        const q = project3D(p, azimuth, elevation)
        return { x: width / 2 + q.x * scale, y: height / 2 - q.y * scale }
      }

      // Draw original unit cube ghost
      const origVerts: Point3[] = Array.from({ length: 8 }, (_, i) => ({
        x: i & 1,
        y: (i >> 1) & 1,
        z: (i >> 2) & 1,
      }))
      const origEdges = origVerts.flatMap((p, i) =>
        [1, 2, 4].flatMap((bit) => (i & bit ? [] : [[p, origVerts[i | bit]]])),
      )
      ctx.save()
      ctx.strokeStyle = colors.gridMajor
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 1.2
      for (const [u, v] of origEdges) {
        const pu = proj(u)
        const pv = proj(v)
        ctx.beginPath()
        ctx.moveTo(pu.x, pu.y)
        ctx.lineTo(pv.x, pv.y)
        ctx.stroke()
      }
      ctx.restore()

      // Draw transformed parallelepiped
      const verts = origVerts.map((p) => apply3(p.x, p.y, p.z))
      const edges = verts.flatMap((p, i) => [1, 2, 4].flatMap((bit) => (i & bit ? [] : [[p, verts[i | bit]]])))
      ctx.save()
      ctx.strokeStyle = determinant(M) < 0 ? colors.danger : colors.accent
      ctx.lineWidth = 2.4
      for (const [u, v] of edges) {
        const pu = proj(u)
        const pv = proj(v)
        ctx.beginPath()
        ctx.moveTo(pu.x, pu.y)
        ctx.lineTo(pv.x, pv.y)
        ctx.stroke()
      }
      ctx.restore()

      // Transformed basis vectors
      const o = proj({ x: 0, y: 0, z: 0 })
      const bases: [Point3, string, string][] = [
        [apply3(1, 0, 0), 'Ae₁', colors.blue],
        [apply3(0, 1, 0), 'Ae₂', colors.green],
        [apply3(0, 0, 1), 'Ae₃', colors.amber],
      ]
      for (const [b, lbl, col] of bases) {
        const pb = proj(b)
        drawArrow(ctx, o.x, o.y, pb.x, pb.y, col, 2.8, 10)
        ctx.fillStyle = col
        ctx.font = '700 12px "Cascadia Code", monospace'
        ctx.fillText(lbl, pb.x + 6, pb.y - 4)
      }
      return
    }

    // 2D Plane visualizers (transform2, eigen, linearSystem)
    const pad = { top: 24, right: 20, bottom: 32, left: 48 }
    const plotW = Math.max(20, width - pad.left - pad.right)
    const plotH = Math.max(20, height - pad.top - pad.bottom)
    const bounds = fitAspectBounds({ minX: -4.5, maxX: 4.5, minY: -4.5, maxY: 4.5 }, plotW, plotH)
    const tf = createPlotTransform(bounds, width, height, pad)

    drawGridAndAxes(ctx, bounds, tf, width, height, colors, { xLabel: 'x₁', yLabel: 'x₂' })

    ctx.save()
    ctx.beginPath()
    ctx.rect(pad.left, pad.top, tf.plotW, tf.plotH)
    ctx.clip()

    if (view.kind === 'transform2' || view.kind === 'eigen') {
      const M = lerpMatrix(view.A, morph)
      const apply = (x: number, y: number): Point => ({
        x: M[0][0] * x + M[0][1] * y,
        y: M[1][0] * x + M[1][1] * y,
      })

      // Transformed grid lines
      ctx.save()
      ctx.strokeStyle = colors.accent
      ctx.globalAlpha = 0.28
      ctx.lineWidth = 1.1
      for (let k = -3; k <= 3; k++) {
        const a = apply(k, -3)
        const b = apply(k, 3)
        ctx.beginPath()
        ctx.moveTo(tf.toPxX(a.x), tf.toPxY(a.y))
        ctx.lineTo(tf.toPxX(b.x), tf.toPxY(b.y))
        ctx.stroke()

        const c = apply(-3, k)
        const d = apply(3, k)
        ctx.beginPath()
        ctx.moveTo(tf.toPxX(c.x), tf.toPxY(c.y))
        ctx.lineTo(tf.toPxX(d.x), tf.toPxY(d.y))
        ctx.stroke()
      }
      ctx.restore()

      // Unit square ghost
      ctx.save()
      ctx.strokeStyle = colors.axis
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.moveTo(tf.toPxX(0), tf.toPxY(0))
      ctx.lineTo(tf.toPxX(1), tf.toPxY(0))
      ctx.lineTo(tf.toPxX(1), tf.toPxY(1))
      ctx.lineTo(tf.toPxX(0), tf.toPxY(1))
      ctx.closePath()
      ctx.stroke()
      ctx.restore()

      // Transformed unit square shaded by det orientation
      const sq = [apply(0, 0), apply(1, 0), apply(1, 1), apply(0, 1)]
      const detNow = M[0][0] * M[1][1] - M[0][1] * M[1][0]
      ctx.save()
      ctx.fillStyle = (detNow < 0 ? colors.danger : colors.accent) + '33'
      ctx.strokeStyle = detNow < 0 ? colors.danger : colors.accent
      ctx.lineWidth = 2
      ctx.beginPath()
      sq.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(tf.toPxX(p.x), tf.toPxY(p.y))
        else ctx.lineTo(tf.toPxX(p.x), tf.toPxY(p.y))
      })
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()

      // Basis vectors Ae1, Ae2
      const oX = tf.toPxX(0)
      const oY = tf.toPxY(0)
      const e1 = apply(1, 0)
      const e2 = apply(0, 1)
      drawArrow(ctx, oX, oY, tf.toPxX(e1.x), tf.toPxY(e1.y), colors.green, 2.8, 10)
      drawArrow(ctx, oX, oY, tf.toPxX(e2.x), tf.toPxY(e2.y), colors.amber, 2.8, 10)
      ctx.font = '700 12px "Cascadia Code", monospace'
      ctx.fillStyle = colors.green
      ctx.fillText('Ae₁', tf.toPxX(e1.x) + 6, tf.toPxY(e1.y) - 6)
      ctx.fillStyle = colors.amber
      ctx.fillText('Ae₂', tf.toPxX(e2.x) + 6, tf.toPxY(e2.y) - 6)

      // Eigenvector invariant lines & arrows for eigen view
      if (view.kind === 'eigen') {
        view.eigen.values.forEach((val, idx) => {
          if (Math.abs(val.im) > 1e-7) return
          const vec = view.eigen.vectors[idx]
          const vx = vec[0].re
          const vy = vec[1].re
          const col = idx === 0 ? colors.violet : colors.danger
          ctx.save()
          ctx.strokeStyle = col
          ctx.shadowColor = col
          ctx.shadowBlur = theme === 'light' ? 2 : 6
          ctx.globalAlpha = 0.7
          ctx.setLineDash([6, 4])
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.moveTo(tf.toPxX(-vx * 6), tf.toPxY(-vy * 6))
          ctx.lineTo(tf.toPxX(vx * 6), tf.toPxY(vy * 6))
          ctx.stroke()
          ctx.restore()

          const scaleLam = 1 + (val.re - 1) * morph
          drawArrow(ctx, oX, oY, tf.toPxX(vx * scaleLam), tf.toPxY(vy * scaleLam), col, 2.8, 10)
          ctx.fillStyle = col
          ctx.font = '700 11.5px "Cascadia Code", monospace'
          ctx.fillText(
            `λ${idx + 1}=${formatNum(val.re, 2)}`,
            tf.toPxX(vx * scaleLam) + 8,
            tf.toPxY(vy * scaleLam) + 4,
          )
        })
      }
      if (Math.abs(detNow) > 1e-8) {
        const center = apply(0.5, 0.5)
        const text = `|det| = ${formatNum(Math.abs(detNow), 2)}`
        ctx.save()
        ctx.font = '600 11px Consolas, monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.strokeStyle = colors.bg
        ctx.lineWidth = 3.5
        ctx.strokeText(text, tf.toPxX(center.x), tf.toPxY(center.y))
        ctx.fillStyle = colors.text
        ctx.fillText(text, tf.toPxX(center.x), tf.toPxY(center.y))
        ctx.restore()
      }
    }

    if (view.kind === 'linearSystem') {
      const lineColors = [colors.blue, colors.amber]
      view.lines.forEach((line, idx) => {
        if (line.equation !== 'line' || line.points.length < 2) return
        ctx.save()
        ctx.strokeStyle = lineColors[idx % 2]
        ctx.lineWidth = 2.6
        ctx.beginPath()
        ctx.moveTo(tf.toPxX(line.points[0].x), tf.toPxY(line.points[0].y))
        ctx.lineTo(tf.toPxX(line.points[1].x), tf.toPxY(line.points[1].y))
        ctx.stroke()
        ctx.restore()
      })

      // Highlight solution point or nullspace direction
      if (view.solution.kind === 'unique' && view.solution.particular) {
        const [sx, sy] = view.solution.particular
        const px = tf.toPxX(sx)
        const py = tf.toPxY(sy)
        ctx.save()
        ctx.fillStyle = colors.green
        ctx.shadowColor = colors.green
        ctx.shadowBlur = 12
        ctx.beginPath()
        ctx.arc(px, py, 6.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = colors.text
        ctx.font = '700 12px "Cascadia Code", monospace'
        ctx.fillText(`解 (${formatNum(sx, 2)}, ${formatNum(sy, 2)})`, px + 10, py - 8)
        ctx.restore()
      } else if (view.solution.kind === 'infinite' && view.solution.nullspace.length) {
        const base = view.solution.particular ?? [0, 0]
        for (const dir of view.solution.nullspace) {
          drawArrow(
            ctx,
            tf.toPxX(base[0]),
            tf.toPxY(base[1]),
            tf.toPxX(base[0] + dir[0]),
            tf.toPxY(base[1] + dir[1]),
            colors.green,
            3,
            10,
          )
        }
      }
    }

    ctx.restore()
  }, [view, morph, azimuth, elevation, size, theme])

  const canMorph = view.kind === 'transform2' || view.kind === 'transform3' || view.kind === 'eigen'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div className="algebra-tools">
        <div className="algebra-legend">
          {view.kind === 'transform2' && (
            <>
              <div className="legend-item">det(A) = {formatNum(view.det, 3)}</div>
              <div className="legend-item">面积倍数 = {formatNum(view.area, 3)}</div>
              <div className="legend-item">rank(A) = {view.rank}</div>
              <div className="legend-item">
                定向: {view.orientation > 0 ? '保持' : view.orientation < 0 ? '翻转' : '降维退化'}
              </div>
            </>
          )}
          {view.kind === 'transform3' && (
            <>
              <div className="legend-item">det(A) = {formatNum(view.det, 3)}</div>
              <div className="legend-item">体积倍数 = {formatNum(view.volume, 3)}</div>
              <div className="legend-item">rank(A) = {view.rank}</div>
            </>
          )}
          {view.kind === 'eigen' && (
            <>
              <div className="legend-item">
                λ₁ = {formatComplex(view.eigen.values[0])} · λ₂ = {formatComplex(view.eigen.values[1])}
              </div>
              <div className="legend-item">
                实对角化: {view.eigen.diagonalizableOverR ? '可对角化' : '不可实对角化'}
              </div>
            </>
          )}
          {view.kind === 'linearSystem' && (
            <>
              <div className="legend-item">
                r(A)={view.solution.rank}, r(A|b)={view.solution.augmentedRank}
              </div>
              <div className="legend-item">
                {view.solution.kind === 'unique'
                  ? '唯一解'
                  : view.solution.kind === 'infinite'
                    ? `无穷多解 (自由维数 ${view.solution.nullspace.length})`
                    : '无解 (矛盾方程组)'}
              </div>
            </>
          )}
        </div>

        {canMorph && (
          <div className="morph-hud">
            <label className="morph-control"><span>I → A</span>
              <RangeControl label="I → A 变换进度" min={0} max={1} step={0.005} value={morph}
                active={morphPlaying} onChange={value => {
                  setMorphPlaying(false)
                  playbackPhase.current = Math.acos(1 - 2 * value) / Math.PI
                  setMorph(value)
                }} />
              <output>{Math.round(morph * 100)}%</output>
            </label>
            <button
              type="button"
              className="hud-btn"
              onClick={() => setMorphPlaying((p) => !p)}
              title={morphPlaying ? '暂停变换插值' : '播放 I → A 线性变换动画'}
            >
              {morphPlaying ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button
              type="button"
              className="hud-btn"
              onClick={() => {
                setMorphPlaying(false)
                playbackPhase.current = 1
                setMorph(1)
              }}
              title="回到目标矩阵 A"
            >
              <RotateCcw size={14} />
            </button>
          </div>
        )}
      </div>
      <div ref={containerRef} className="viewport-canvas-area">
        <canvas
          ref={canvasRef}
          className={`interactive-canvas ${view.kind === 'transform3' ? 'grab' : ''}`}
          onPointerDown={(e) => {
            if (view.kind !== 'transform3') return
            e.currentTarget.setPointerCapture(e.pointerId)
            dragRef.current = { active: true, x: e.clientX, y: e.clientY, az: azimuth, el: elevation }
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return
            setAzimuth(dragRef.current.az + (e.clientX - dragRef.current.x) * 0.008)
            setElevation(Math.max(-1.2, Math.min(1.4, dragRef.current.el + (e.clientY - dragRef.current.y) * 0.008)))
          }}
          onLostPointerCapture={() => { dragRef.current.active = false }}
          onPointerUp={() => {
            dragRef.current.active = false
          }}
        />
      </div>

      {/* Compact bottom matrix readout strip */}
      <div className="matrix-readout-strip">
        <MatrixCard title="矩阵 A" matrix={view.A} />
        {view.kind === 'eigen' && view.basis && <MatrixCard title="特征基 P / Q" matrix={view.basis} />}
        {view.kind === 'eigen' && view.diagonal && <MatrixCard title="对角阵 Λ" matrix={view.diagonal} />}
        {view.kind === 'linearSystem' && (
          <MatrixCard title="增广行最简 RREF" matrix={view.solution.reduced} />
        )}
      </div>
    </div>
  )
}
