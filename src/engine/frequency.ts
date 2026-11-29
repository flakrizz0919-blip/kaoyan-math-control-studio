import type { Complex, TransferFunction } from '../types'
import {
  complex,
  cdiv,
  cmul,
  cexp,
  cabs,
  cadd,
  conj,
  polyEval,
  polynomialRoots,
  polyAdd,
  polyTrim,
} from './complex'
import { linspace } from './mathEval'

const deg = 180 / Math.PI
export function transferAt(tf: TransferFunction, s: Complex) {
  return cmul(
    cdiv(polyEval(tf.num, s), polyEval(tf.den, s)),
    cexp(complex(-(tf.delay ?? 0) * s.re, -(tf.delay ?? 0) * s.im)),
  )
}
export const frequencyResponse = (tf: TransferFunction, w: number) => transferAt(tf, complex(0, w))
export interface BodePoint {
  omega: number
  magnitudeDb: number | null
  phaseDeg: number | null
}
function lowPhase(p: number[]) {
  let i = p.length - 1
  while (i > 0 && !p[i]) i--
  return (p[i] < 0 ? 180 : 0) + (p.length - 1 - i) * 90
}
function frequencyGrid(tf: TransferFunction, min: number, max: number, count: number) {
  if (min <= 0 || max <= min) throw new RangeError('Expected a positive frequency band')
  const grid = linspace(Math.log(min), Math.log(max), count).map(Math.exp)
  grid[0] = min
  grid[grid.length - 1] = max
  if (count < 601) return grid

  const frequencies = new Set(grid)
  const include = (w: number) => {
    if (w > min && w < max) frequencies.add(w)
  }
  for (const root of [...polynomialRoots(tf.den), ...polynomialRoots(tf.num)]) {
    const center = cabs(root)
    if (!center || root.im < 0) continue
    // The real part sets the half-width of an isolated, lightly damped resonance.
    const width = Math.min(0.25, Math.max(1e-6, Math.abs(root.re) / center))
    for (const offset of linspace(-3, 3, 25)) include(center * Math.exp(width * offset))
    if (root.im > 0) {
      include(root.im)
      include(Math.sqrt(Math.max(0, root.im ** 2 - root.re ** 2)))
    }
  }
  return [...frequencies].sort((a, b) => a - b)
}
export function bode(tf: TransferFunction, min = 0.01, max = 100, count = 601): BodePoint[] {
  let last = lowPhase(tf.num) - lowPhase(tf.den)
  return frequencyGrid(tf, min, max, count).map((omega) => {
    const z = frequencyResponse({ ...tf, delay: 0 }, omega),
      mag = cabs(z)
    if (!Number.isFinite(mag) || mag === 0) return { omega, magnitudeDb: null, phaseDeg: null }
    const wrapped = Math.atan2(z.im, z.re) * deg
    last = wrapped + 360 * Math.round((last - wrapped) / 360)
    return { omega, magnitudeDb: 20 * Math.log10(mag), phaseDeg: last - omega * (tf.delay ?? 0) * deg }
  })
}
interface Crossover {
  omega: number
  margin: number
}
export function stabilityMargins(tf: TransferFunction, min = 0.001, max = 1000, count = 601) {
  const points = bode(tf, min, max, count)
  const gainCrossings: Crossover[] = [],
    phaseCrossings: Crossover[] = []
  function add(list: Crossover[], p: Crossover) {
    if (!list.length || Math.abs(Math.log(p.omega / list[list.length - 1].omega)) > 1e-7) list.push(p)
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    if (a.magnitudeDb === null || b.magnitudeDb === null || a.phaseDeg === null || b.phaseDeg === null)
      continue
    const am = a.magnitudeDb,
      bm = b.magnitudeDb,
      ap = a.phaseDeg,
      bp = b.phaseDeg
    function refine(target: number, phase: boolean) {
      let lo = 0,
        hi = 1
      const coordinate = (k: number) => {
        const w = a.omega * (b.omega / a.omega) ** k,
          z = frequencyResponse(tf, w)
        const wrapped = Math.atan2(z.im, z.re) * deg
        const angle = wrapped + 360 * Math.round((ap + (bp - ap) * k - wrapped) / 360)
        return { w, angle, db: 20 * Math.log10(cabs(z)) }
      }
      const first = (phase ? ap : am) - target
      for (let k = 0; k < 36; k++) {
        const mid = (lo + hi) / 2,
          p = coordinate(mid)
        if (((phase ? p.angle : p.db) - target) * first > 0) lo = mid
        else hi = mid
      }
      return coordinate((lo + hi) / 2)
    }
    if (am !== bm && am * bm <= 0) {
      const p = refine(0, false)
      const margin = p.angle + 180 - 360 * Math.round((p.angle + 180) / 360)
      add(gainCrossings, { omega: p.w, margin })
    }
    if (ap !== bp)
      for (
        let k = Math.ceil((Math.min(ap, bp) + 180) / 360);
        k <= Math.floor((Math.max(ap, bp) + 180) / 360);
        k++
      ) {
        const p = refine(-180 + 360 * k, true)
        add(phaseCrossings, { omega: p.w, margin: -p.db })
      }
  }
  const nearest = (list: Crossover[]) =>
    list.reduce<Crossover | null>((v, x) => (!v || Math.abs(x.margin) < Math.abs(v.margin) ? x : v), null)
  const pm = nearest(gainCrossings),
    gm = nearest(phaseCrossings)
  return {
    gainCrossings,
    phaseCrossings,
    gainCrossover: pm?.omega ?? null,
    phaseMarginDeg: pm?.margin ?? null,
    phaseCrossover: gm?.omega ?? null,
    gainMarginDb: gm?.margin ?? null,
    gainMargin: gm ? 10 ** (gm.margin / 20) : null,
    band: [min, max],
  }
}
export function nyquistCurve(tf: TransferFunction, min = 0.01, max = 100, count = 601) {
  const axisPoles = polynomialRoots(tf.den)
    .filter(p => p.im >= min && p.im <= max && Math.abs(p.re) <= 1e-12 * p.im)
    .map(p => p.im)
    .sort((a, b) => a - b)
  type Sample = Complex & { omega: number }
  const positiveSegments: Sample[][] = []
  let segment: Sample[] = []
  let pole = 0
  for (const omega of frequencyGrid(tf, min, max, count)) {
    while (pole < axisPoles.length && axisPoles[pole] < omega) {
      if (segment.length) positiveSegments.push(segment)
      segment = []
      pole++
    }
    if (omega === axisPoles[pole]) continue
    const z = frequencyResponse(tf, omega)
    if (Number.isFinite(z.re) && Number.isFinite(z.im)) segment.push({ omega, ...z })
    else {
      if (segment.length) positiveSegments.push(segment)
      segment = []
    }
  }
  if (segment.length) positiveSegments.push(segment)
  const negativeSegments = positiveSegments.map(points =>
    points.map(z => ({ omega: -z.omega, ...conj(z) })).reverse(),
  ).reverse()
  return { positive: positiveSegments.flat(), negative: negativeSegments.flat(), positiveSegments, negativeSegments }
}
/** Clockwise contour around the open RHP. CCW image winding W gives Z=P-W=P-2N.
 * Imaginary-axis poles are excluded with rightward semicircles. Critical contours have no winding. */
export function nyquistCriterion(tf: TransferFunction, radius = 200, epsilon = 0.01, steps = 121) {
  const poles = polynomialRoots(tf.den),
    P = poles.filter((z) => z.re > 1e-7).length
  const axis = poles
    .filter((z) => Math.abs(z.re) <= 1e-7 && Math.abs(z.im) < radius)
    .map((z) => z.im)
    .sort((a, b) => a - b)
    .filter((v, i, a) => !i || v - a[i - 1] > 1e-6)
  const contour: Complex[] = [],
    indentations: Complex[][] = []
  const appendAxis = (a: number, b: number) => {
    // Exponential spacing resolves the origin even on a large outer contour.
    const t = linspace(Math.asinh(a), Math.asinh(b), steps)
    contour.push(...t.map((v) => complex(0, Math.sinh(v))))
  }
  let last = -radius
  for (let i = 0; i < axis.length; i++) {
    const v = axis[i],
      r = Math.min(epsilon, (v - last) / 3, ((axis[i + 1] ?? radius) - v) / 3)
    appendAxis(last, v - r)
    const arc = linspace(-Math.PI / 2, Math.PI / 2, steps).map((t) =>
      complex(r * Math.cos(t), v + r * Math.sin(t)),
    )
    contour.push(...arc)
    indentations.push(arc.map((s) => transferAt(tf, s)))
    last = v + r
  }
  appendAxis(last, radius)
  contour.push(
    ...linspace(Math.PI / 2, -Math.PI / 2, steps).map((t) =>
      complex(radius * Math.cos(t), radius * Math.sin(t)),
    ),
  )
  const image = contour.map((s) => transferAt(tf, s)),
    shifted = image.map((z) => cadd(z, complex(1)))
  let change = 0
  for (let i = 1; i < shifted.length; i++) {
    const z = cmul(shifted[i], conj(shifted[i - 1]))
    change += Math.atan2(z.im, z.re)
  }
  const closed = tf.delay ? null : polynomialRoots(polyAdd(tf.den, tf.num))
  const critical =
    shifted.some((z) => cabs(z) < 1e-8) ||
    !!closed?.some((z) => Math.abs(z.re) < 1e-7) ||
    (!tf.delay && polyTrim(polyAdd(tf.den, tf.num)).every((x) => x === 0))
  const winding = critical ? null : Math.round(change / (2 * Math.PI))
  return {
    contour,
    image,
    indentations,
    P,
    winding,
    N: winding === null ? null : winding / 2,
    Z: winding === null ? null : P - winding,
    critical,
  }
}
