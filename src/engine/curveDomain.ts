import type { CartesianModel, Range } from '../types'

export const DEFAULT_CURVE_DOMAIN: Range = [-4, 4]
export const CURVE_SAMPLES = 321

const fixedModels = new Set<CartesianModel>([
  'asin', 'acos', 'atanh', 'dirichlet', 'thomae', 'oscillation', 'integralZero', 'integralInfinity',
])
const positiveModels = new Set<CartesianModel>([
  'log', 'naturalLog', 'powerExpX', 'powerExpInv', 'odeEuler', 'limitEuler',
])

export function cartesianDomainMin(model: CartesianModel): number | undefined {
  if (fixedModels.has(model) || model.startsWith('taylor')) return undefined
  if (positiveModels.has(model)) return 1e-4
  if (model === 'acosh') return 1
  if (model === 'limitLog') return -1 + 1e-4
  return -120
}

/** Sample the visible interval with a buffer so short pans reuse the current data. */
export function visibleSamplingDomain(visible: Range, sampled: Range, min = -120): Range | undefined {
  const lo = Math.max(visible[0], min)
  const hi = Math.min(visible[1], 120)
  if (!(hi > lo)) return
  const span = hi - lo
  const tolerance = span * 1e-10
  if (lo >= sampled[0] - tolerance && hi <= sampled[1] + tolerance && span * 3 >= sampled[1] - sampled[0]) return
  const buffer = span * 0.15
  return [Math.max(min, lo - buffer), Math.min(120, hi + buffer)]
}

export function viewportSampleCount(domain: Range, initial: Range, count = CURVE_SAMPLES) {
  return Math.min(2401, Math.max(count, Math.ceil(count * (domain[1] - domain[0]) / (initial[1] - initial[0]))))
}
