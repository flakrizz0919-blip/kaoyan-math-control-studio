import type { Point, TransferFunction } from '../types'
import { transferViews, routhTable } from './classicalLab'
import { cabs, polyAdd, polyMul, polynomialRoots } from './complex'
import { stabilityMargins } from './frequency'
import { linspace } from './mathEval'
import { rootLocus } from './rootLocus'

export function analyzeSandboxTransfer(input: TransferFunction) {
  const leading = input.den[0]
  const tf = {
    num: input.num.map(v => v / leading), den: input.den.map(v => v / leading), delay: input.delay ?? 0,
  }
  if (![...tf.den, ...tf.num].every(v => Number.isFinite(v) && Math.abs(v) <= 1e50))
    throw new RangeError('归一化后的系数超出可绘图范围')
  if (!Number.isFinite(tf.delay) || tf.delay < 0) throw new RangeError('时延须为非负有限数')
  const poles = polynomialRoots(tf.den)
  if (!poles.every(z => Number.isFinite(cabs(z)))) throw new RangeError('当前系数无法可靠求出极点')
  const speed = Math.max(1, ...poles.map(cabs))
  const growth = Math.max(0, ...poles.map(z => z.re))
  const decay = Math.min(Infinity, ...poles.filter(z => z.re < 0).map(z => -z.re))
  const duration = Math.min(Math.max(8, 6 / decay), 60, growth > 0 ? 20 / growth : Infinity, 200 / speed)
  if (tf.delay + duration <= tf.delay) throw new RangeError('时延与系统的响应时间尺度相差过大')
  const upper = tf.delay ? Math.min(1000, 100 * Math.PI / tf.delay) : 1000
  return {
    kind: 'control' as const, ...transferViews(tf, tf.delay + duration),
    routh: routhTable(tf.den), margins: stabilityMargins(tf, Math.min(0.001, upper / 1e4), upper),
  }
}

export function sandboxRootLocus(input: TransferFunction) {
  const delay = input.delay ?? 0
  const tf = delay ? {
    num: polyMul(input.num, [-delay / 2, 1]), den: polyMul(input.den, [delay / 2, 1]),
  } : { num: input.num, den: input.den }
  if (tf.num.length < tf.den.length && tf.num.some(v => v !== 0))
    return { kind: 'branches' as const, tf, locus: rootLocus(tf, 60, 241) }
  // Leading-coefficient cancellation can send branches through infinity. A sampled
  // point locus shows all finite poles without inserting artificial connecting lines.
  const points: Point[] = []
  const gains = linspace(0, 1, 401).map(t => 60 * t * t)
  for (const gain of gains)
    for (const z of polynomialRoots(polyAdd(tf.den, tf.num, gain)))
      if (Number.isFinite(cabs(z))) points.push({ x: z.re, y: z.im })
  return { kind: 'points' as const, tf, points }
}
