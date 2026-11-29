import type { Complex, Parameters, Point, Series } from '../types'
import { cabs, cexp, complex, polynomialRoots, polyEval, polyTrim } from './complex'
import { linspace } from './mathEval'
import { dot, matVec, matrixExp } from './matrix'
import { characteristicPolynomial } from './stateSpace'
import { canonicalRealization, timeResponse } from './timeResponse'

export const mapSToZ = (s: Complex, period: number) => cexp(complex(s.re * period, s.im * period))
const point = (z: Complex): Point => ({ x: z.re, y: z.im })

/** Descending powers, with an equivalent Schur reduction at each pair of Jury rows. */
export function juryTable(coefficients: number[]) {
  const p = polyTrim(coefficients)
  if (p.length < 2 || !p.every(Number.isFinite)) throw new RangeError('Expected a finite polynomial of positive degree')
  const signed = p.map(value => value * Math.sign(p[0]))
  const degree = p.length - 1
  const atOne = polyEval(signed, complex(1)).re
  const atMinusOne = (-1) ** degree * polyEval(signed, complex(-1)).re
  const checks = [
    { label: 'D(1) > 0', left: atOne, right: 0, relation: '>', pass: atOne > 0 },
    { label: '(−1)ⁿ D(−1) > 0', left: atMinusOne, right: 0, relation: '>', pass: atMinusOne > 0 },
    { label: '|a₀| < aₙ', left: Math.abs(signed.at(-1)!), right: signed[0], relation: '<', pass: Math.abs(signed.at(-1)!) < signed[0] },
  ]
  const rows = []
  let row = signed
  for (let order = degree; order >= 1; order--) {
    const reverse = [...row].reverse()
    const leading = Math.abs(row[0])
    const constant = Math.abs(reverse[0])
    rows.push({ order, forward: row, reverse, leading, constant, pass: constant < leading })
    if (order > 1) {
      // Scale only when needed to keep the determinant products in a useful floating-point range.
      const scale = Math.max(...row.map(Math.abs))
      const divisor = scale > 1e50 || (scale > 0 && scale < 1e-50) ? scale : 1
      row = row.slice(0, -1).map((value, i) =>
        (row[0] / divisor) * (value / divisor) - (reverse[0] / divisor) * (reverse[i] / divisor))
    }
  }
  const stable = checks.every(check => check.pass) && rows.every(entry => entry.pass)
  const roots = polynomialRoots(p)
  return { checks, rows, stable, roots }
}

export function szMap(period: number, zeta: number, wn: number, sigma: number, samples = 181) {
  const family = [
    { label: '等阻尼比 ζ', points: linspace(-8, 8, samples).map(w =>
      complex(-Math.abs(w) * zeta, w * Math.sqrt(1 - zeta * zeta))) },
    { label: '等自然频率 ωₙ', points: linspace(Math.PI / 2, 3 * Math.PI / 2, samples).map(theta =>
      complex(wn * Math.cos(theta), wn * Math.sin(theta))) },
    { label: '等实部 σ', points: linspace(-8, 8, samples).map(w => complex(sigma, w)) },
  ]
  const pole = complex(-wn * zeta, wn * Math.sqrt(1 - zeta * zeta))
  const sPlane: Series[] = family.map(line => ({ label: line.label, segments: [line.points.map(point)] }))
  const zPlane: Series[] = family.map(line => ({
    label: line.label, segments: [line.points.map(s => point(mapSToZ(s, period)))],
  }))
  return { kind: 'szMap' as const, sPlane, zPlane, sPole: point(pole), zPole: point(mapSToZ(pole, period)) }
}

export function zohStep(period: number, zeta: number, wn: number, gain: number, samples = 181) {
  if (!(period > 0) || !(wn > 0) || ![period, zeta, wn, gain].every(Number.isFinite))
    throw new RangeError('Expected finite parameters and a positive sampling period and natural frequency')
  const plant = { num: [wn ** 2], den: [1, 2 * zeta * wn, wn ** 2] }
  const { A, B, C } = canonicalRealization(plant)
  // The last column of the augmented exponential is the exact held-input integral.
  const transition = matrixExp([...A.map((row, i) => [...row, B[i]]), [0, 0, 0]], period)
  const ad = transition.slice(0, 2).map(row => row.slice(0, 2))
  const bd = transition.slice(0, 2).map(row => row[2])
  const closedA = ad.map((row, i) => row.map((value, j) => value - gain * bd[i] * C[j]))
  const poles = polynomialRoots(characteristicPolynomial(closedA))
  const radius = Math.max(...poles.map(cabs))
  const steps = Math.min(2000, Math.max(7, Math.ceil(8 / period)))
  const end = steps * period
  function staircase(feedback: boolean) {
    let state = [0, 0]
    const points: Point[] = [{ x: 0, y: 0 }]
    for (let k = 1; k <= steps; k++) {
      const output = dot(C, state)
      const input = feedback ? gain * (1 - output) : 1
      state = matVec(ad, state).map((v, i) => v + bd[i] * input)
      points.push({ x: k * period, y: output }, { x: k * period, y: dot(C, state) })
    }
    return points
  }
  const closed = staircase(true)
  const target = gain / (1 + gain)
  const overshoot = radius < 1 && target > 0 && Number.isFinite(target)
    ? 100 * Math.max(0, ...closed.map(p => (p.y - target) / target))
    : null
  const series: Series[] = [
    { label: '连续对象阶跃', segments: timeResponse(plant, 'step', end, samples).segments },
    { label: 'ZOH 开环采样值', segments: [staircase(false)] },
    { label: 'ZOH 闭环采样值', segments: [closed] },
  ]
  return { kind: 'zoh' as const, series, poles, radius, overshoot }
}

export function juryLab(p: Parameters) {
  const coefficients = [1, p.a2, p.a1, p.a0]
  return { kind: 'jury' as const, ...juryTable(coefficients) }
}
