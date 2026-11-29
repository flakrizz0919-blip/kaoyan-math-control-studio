import type { Complex, TransferFunction } from '../types'
import {
  cabs,
  cdiv,
  complex,
  csub,
  derivative,
  polyAdd,
  polyEval,
  polyMul,
  polynomialRoots,
  polyTrim,
} from './complex'
import { linspace } from './mathEval'

/** Minimum total squared displacement across branches (Hungarian assignment). */
function match(previous: Complex[], next: Complex[]) {
  const n = previous.length,
    u = Array(n + 1).fill(0),
    v = Array(n + 1).fill(0),
    p = Array(n + 1).fill(0),
    way = Array(n + 1).fill(0)
  for (let i = 1; i <= n; i++) {
    p[0] = i
    let j = 0
    const min = Array(n + 1).fill(Infinity),
      used = Array(n + 1).fill(false)
    do {
      used[j] = true
      const row = p[j]
      let delta = Infinity,
        chosen = 0
      for (let k = 1; k <= n; k++)
        if (!used[k]) {
          const cost = cabs(csub(previous[row - 1], next[k - 1])) ** 2 - u[row] - v[k]
          if (!Number.isFinite(cost)) throw new RangeError('根轨迹的数值范围过大')
          if (cost < min[k]) {
            min[k] = cost
            way[k] = j
          }
          if (min[k] < delta) {
            delta = min[k]
            chosen = k
          }
        }
      for (let k = 0; k <= n; k++) {
        if (used[k]) {
          u[p[k]] += delta
          v[k] -= delta
        } else min[k] -= delta
      }
      j = chosen
    } while (p[j])
    do {
      const k = way[j]
      p[j] = p[k]
      j = k
    } while (j)
  }
  const sorted: Complex[] = []
  for (let j = 1; j <= n; j++) sorted[p[j] - 1] = next[j - 1]
  return sorted
}
/** Re P(jw)=E(w²), Im P(jw)=w O(w²). */
function evenOdd(p: number[]) {
  const even: number[] = [],
    odd: number[] = []
  ;[...p].reverse().forEach((x, i) => (i % 2 ? odd : even).push((-1) ** Math.floor(i / 2) * x))
  return [polyTrim(even.reverse()), polyTrim(odd.reverse())]
}
export function rootLocus(tf: TransferFunction, maxGain = 30, count = 361, feedback: 1 | -1 = 1) {
  const d = polyTrim(tf.den),
    n = polyTrim(tf.num)
  if (tf.delay || d.length <= n.length || n.every((v) => v === 0))
    throw new RangeError('Root locus expects a strictly proper nonzero rational transfer')
  const poles = polynomialRoots(d),
    zeros = polynomialRoots(n),
    excess = poles.length - zeros.length
  const centroid = (poles.reduce((s, z) => s + z.re, 0) - zeros.reduce((s, z) => s + z.re, 0)) / excess
  const offset = (feedback * n[0]) / d[0] > 0 ? 1 : 0
  const asymptoteAngles = Array.from({ length: excess }, (_, i) => ((2 * i + offset) * 180) / excess)
  const gainAt = (s: Complex) => {
    const num = polyEval(n, s)
    if (cabs(num) < 1e-12) return null
    const k = cdiv(polyEval(d, s), num)
    return Math.abs(k.im) < 1e-7 * (1 + Math.abs(k.re)) && -feedback * k.re >= -1e-9
      ? Math.max(0, -feedback * k.re)
      : null
  }
  const stationary = polyAdd(polyMul(derivative(d), n), polyMul(d, derivative(n)), -1)
  const breakaways = polynomialRoots(stationary).flatMap((z) => {
    const gain = gainAt(z)
    return Math.abs(z.im) < 1e-7 && gain !== null ? [{ x: z.re, gain }] : []
  })
  const [de, do_] = evenOdd(d),
    [ne, no] = evenOdd(n)
  const crossPoly = polyAdd(polyMul(de, no), polyMul(do_, ne), -1)
  const ws = [
    0,
    ...polynomialRoots(crossPoly)
      .filter((z) => Math.abs(z.im) < 1e-7 && z.re > 1e-10)
      .map((z) => Math.sqrt(z.re)),
  ]
  const crossings = ws.flatMap((omega) => {
    const gain = gainAt(complex(0, omega))
    return gain === null ? [] : [{ omega, gain }]
  })
  const gainSet = new Set(linspace(0, 1, count).map((t) => maxGain * t * t))
  const spacing = maxGain / (count - 1)
  for (const { gain } of [...breakaways, ...crossings]) {
    if (gain < 0 || gain > maxGain) continue
    gainSet.add(gain)
    // Follow the square-root split at a repeated root from both sides.
    for (const fraction of [0.01, 0.04, 0.16, 0.5]) {
      for (const sign of [-1, 1]) {
        const nearby = gain + sign * spacing * fraction
        if (nearby > 0 && nearby < maxGain) gainSet.add(nearby)
      }
    }
  }
  const gains = [...gainSet].sort((a, b) => a - b)
  const branches = poles.map((z) => [z])
  for (const gain of gains.slice(1)) {
    const roots = polynomialRoots(polyAdd(d, n, feedback * gain))
    const sorted = match(
      branches.map((branch) => branch[branch.length - 1]),
      roots,
    )
    sorted.forEach((z, i) => branches[i].push(z))
  }
  return { gains, branches, poles, zeros, centroid, asymptoteAngles, breakaways, crossings }
}
