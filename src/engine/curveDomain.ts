import type { CartesianModel, Range } from '../types'

export const DEFAULT_CURVE_DOMAIN: Range = [-4, 4]
export const CURVE_SAMPLES = 601
export const CURVE_LIMIT = 1e6
export interface CurveDomain {
  min: number
  max: number
  openMin?: boolean
  openMax?: boolean
}

export function cartesianDomain(model: CartesianModel, initial: Range = DEFAULT_CURVE_DOMAIN): CurveDomain {
  switch (model) {
    case 'asin': case 'acos': return { min: -1, max: 1 }
    case 'atanh': return { min: -1, max: 1, openMin: true, openMax: true }
    case 'thomae': case 'dirichlet': return { min: initial[0], max: initial[1] }
    case 'integralZero': return { min: 0, max: 1, openMin: true }
    case 'integralInfinity': case 'acosh': return { min: 1, max: CURVE_LIMIT }
    case 'limitLog': return { min: -1, max: CURVE_LIMIT, openMin: true }
    case 'log': case 'naturalLog': case 'powerExpX': case 'powerExpInv': case 'odeEuler':
      return { min: 0, max: CURVE_LIMIT, openMin: true }
    default: return { min: -CURVE_LIMIT, max: CURVE_LIMIT }
  }
}

export function cartesianDomainMin(model: CartesianModel) {
  return cartesianDomain(model).min
}

/** Buffer pans and approach open endpoints more closely as the visible span shrinks. */
export function visibleSamplingDomain(visible: Range, sampled: Range, bounds: CurveDomain | number = -CURVE_LIMIT): Range | undefined {
  const domain = typeof bounds === 'number' ? { min: bounds, max: CURVE_LIMIT } : bounds
  const lo = Math.max(visible[0], domain.min)
  const hi = Math.min(visible[1], domain.max)
  if (!(hi > lo)) return
  const span = hi - lo
  const epsilon = (edge: number) => Math.max(Number.MIN_VALUE, Math.abs(edge) * Number.EPSILON, span * 1e-10)
  const min = domain.min + (domain.openMin ? epsilon(domain.min) : 0)
  const max = domain.max - (domain.openMax ? epsilon(domain.max) : 0)
  if (Math.max(lo, min) >= sampled[0] && Math.min(hi, max) <= sampled[1] && span * 3 >= sampled[1] - sampled[0]) return
  const range: Range = [Math.max(min, lo - span * 0.15), Math.min(max, hi + span * 0.15)]
  if (range[1] > range[0]) return range
}

export function viewportSampleCount(domain: Range, initial: Range, count = CURVE_SAMPLES, width = 600, gesture = false) {
  const ratio = (domain[1] - domain[0]) / (initial[1] - initial[0])
  return Math.min(gesture ? 1001 : 2401, Math.max(CURVE_SAMPLES, Math.ceil(count * ratio), Math.ceil(width)))
}
