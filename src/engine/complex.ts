import type { Complex } from '../types'

export const complex = (re: number, im = 0): Complex => ({ re, im })
export const cadd = (a: Complex, b: Complex) => complex(a.re + b.re, a.im + b.im)
export const csub = (a: Complex, b: Complex) => complex(a.re - b.re, a.im - b.im)
export const cmul = (a: Complex, b: Complex) => complex(a.re * b.re - a.im * b.im, a.im * b.re + a.re * b.im)
export const cabs = (z: Complex) => Math.hypot(z.re, z.im)
export const cdiv = (a: Complex, b: Complex) => {
  const scale = Math.max(Math.abs(b.re), Math.abs(b.im))
  const x = b.re / scale,
    y = b.im / scale,
    d = x * x + y * y
  return complex(((a.re / scale) * x + (a.im / scale) * y) / d, ((a.im / scale) * x - (a.re / scale) * y) / d)
}
export const cexp = (z: Complex) => complex(Math.exp(z.re) * Math.cos(z.im), Math.exp(z.re) * Math.sin(z.im))
export const conj = (z: Complex) => complex(z.re, -z.im)
export function polyEval(p: number[], z: Complex) {
  return p.reduce((v, a) => cadd(cmul(v, z), complex(a)), complex(0))
}
export function polyTrim(p: number[]) {
  const i = p.findIndex((x) => x !== 0)
  return i < 0 ? [0] : p.slice(i)
}
export function polyAdd(p: number[], q: number[], scale = 1) {
  const n = Math.max(p.length, q.length)
  return polyTrim(
    Array.from({ length: n }, (_, i) => (p[i - n + p.length] ?? 0) + scale * (q[i - n + q.length] ?? 0)),
  )
}
export function polyMul(p: number[], q: number[]) {
  const a = Array<number>(p.length + q.length - 1).fill(0)
  p.forEach((v, i) =>
    q.forEach((w, j) => {
      a[i + j] += v * w
    }),
  )
  return polyTrim(a)
}
export const derivative = (p: number[]) => p.slice(0, -1).map((a, i) => a * (p.length - 1 - i))
/** Horner evaluation, exact origin deflation, analytic degree <= 2, simultaneous Durand–Kerner for higher orders. */
export function polynomialRoots(coefficients: number[]): Complex[] {
  const p = polyTrim(coefficients)
  if (p.length === 1) return []
  if (p.at(-1) === 0) return [complex(0), ...polynomialRoots(p.slice(0, -1))]
  const q = p.map((x) => x / p[0]),
    n = q.length - 1
  if (n === 1) return [complex(-q[1])]
  if (n === 2) {
    const b = q[1],
      c = q[2],
      d = b * b - 4 * c
    if (d < 0) return [complex(-b / 2, Math.sqrt(-d) / 2), complex(-b / 2, -Math.sqrt(-d) / 2)]
    const r = -(b + (b < 0 ? -1 : 1) * Math.sqrt(d)) / 2
    return [complex(r), complex(c / r)]
  }
  // Repeated roots converge slowly in simultaneous iteration. Recognize a pure power first.
  const mean = -q[1] / n
  let power = [1]
  for (let i = 0; i < n; i++) power = polyMul(power, [1, -mean])
  if (power.every((v, i) => Math.abs(v - q[i]) <= 8 * Number.EPSILON * Math.max(Math.abs(v), Math.abs(q[i]))))
    return Array.from({ length: n }, () => complex(mean))
  const radius = 2 * Math.max(...q.slice(1).map((v, i) => Math.abs(v) ** (1 / (i + 1))))
  let z = Array.from({ length: n }, (_, i) =>
    cmul(complex(radius), cexp(complex(0, (2 * Math.PI * (i + 0.17)) / n))),
  )
  for (let it = 0; it < 400; it++) {
    let delta = 0
    const next = z.map((v, i) => {
      const den = z.reduce((a, w, j) => (i === j ? a : cmul(a, csub(v, w))), complex(1))
      if (!cabs(den)) return cadd(v, complex(1e-10, 1e-10))
      const step = cdiv(polyEval(q, v), den)
      delta = Math.max(delta, cabs(step))
      return csub(v, step)
    })
    z = next
    if (delta < 1e-12 * (1 + Math.max(...z.map(cabs)))) break
  }
  return z.map((v) => complex(v.re, Math.abs(v.im) < 1e-10 * (1 + Math.abs(v.re)) ? 0 : v.im))
}
