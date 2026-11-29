import type { CatalogItem, EvaluationOptions, Parameters, ParamDef } from '../types'
import { DEFAULT_CURVE_DOMAIN } from './curveDomain'
import { cartesianLab, planeCurveLab, surfaceLab } from './calculusLab'
import { transformationLab, eigenLab, quadraticLab, systemLab } from './algebraLab'
import { determinantLab } from './determinants'
import { classicalLab, locusLab, nonlinearLab } from './classicalLab'
import { juryLab, szMap, zohStep } from './discreteControl'
import {
  canonicalLab,
  feedbackLab,
  lyapunovLab,
  observerLab,
  phaseLab,
  reachabilityLab,
  transitionLab,
} from './modernLab'

export function defaultParameters(item: Pick<CatalogItem, 'params'>): Parameters {
  return Object.fromEntries(item.params.map((p) => [p.key, p.defaultValue]))
}
function parameterValue(def: ParamDef, value: number) {
  if (!Number.isFinite(value)) throw new RangeError('Invalid parameter ' + def.key)
  const steps = Math.round((value - def.min) / def.step)
  return Math.max(def.min, Math.min(def.max, Number((def.min + steps * def.step).toPrecision(14))))
}
/** Pure UI entry point. Parameter values are snapped to their declared sliders.
 * Numeric singularities are represented with null, missing mesh cells, or segmented paths. */
export function evaluateItem(item: CatalogItem, overrides: Parameters = {}, options: EvaluationOptions = {}) {
  const preset = options.preset ? item.config.presets?.[options.preset] : {}
  if (!preset) throw new RangeError('Unknown preset ' + options.preset)
  const supplied = { ...preset, ...overrides },
    p: Parameters = {}
  for (const def of item.params) p[def.key] = parameterValue(def, supplied[def.key] ?? def.defaultValue)
  const i = options.variant ?? 0,
    n = options.samples ?? (item.plotKind === 'rootLocus' ? 361 : item.plotKind === 'discreteControl' ? 161 : 401),
    variant = item.config.variants[i]
  if (!variant || !Number.isInteger(i)) throw new RangeError('Unknown model variant')
  if (!Number.isInteger(n) || n < 2 || n > 20001) throw new RangeError('Samples must be between 2 and 20001')
  if (
    options.gridSize !== undefined &&
    (!Number.isInteger(options.gridSize) || options.gridSize < 2 || options.gridSize > 501)
  )
    throw new RangeError('Grid size must be 2–501')
  const domain = options.domain ?? variant.domain ?? DEFAULT_CURVE_DOMAIN
  if (!domain.every(Number.isFinite) || domain[0] >= domain[1])
    throw new RangeError('Expected an increasing finite domain')
  switch (item.plotKind) {
    case 'cartesian':
      return cartesianLab(item.config.variants[i].model, p, domain, n, variant.label, options)
    case 'parametric':
    case 'polar':
      return planeCurveLab(item.config.variants[i].model, p, domain, n, variant.label, options)
    case 'surface3d':
      return surfaceLab(item.config.variants[i].model, p, options)
    case 'matrix2d':
      return transformationLab(item.config.variants[i].model, p)
    case 'determinant':
      return {
        kind: 'determinant' as const,
        ...determinantLab(item.config.variants[i].model, p.n, p.a, p.b, p.c, p.row),
      }
    case 'eigen2d':
      return eigenLab(item.config.variants[i].model, p)
    case 'quadraticForm':
      return quadraticLab(p, options.gridSize)
    case 'linearSystem':
      return systemLab(item.config.variants[i].model, p)
    case 'controlSystem':
      return classicalLab(item.config.variants[i].model, p, n)
    case 'discreteControl': {
      const model = item.config.variants[i].model
      if (model === 'szMap') return szMap(p.T, p.zeta, p.wn, p.sigma, n)
      if (model === 'zoh') return zohStep(p.T, p.zeta, p.wn, p.K, n)
      return juryLab(p)
    }
    case 'rootLocus':
      return locusLab(item.config.variants[i].model, p, n)
    case 'nonlinearity':
      return nonlinearLab(item.config.variants[i].model, p, options)
    case 'phasePortrait':
      return phaseLab(p, n)
    case 'stateTransition':
      return transitionLab(p, n)
    case 'controllability':
      return reachabilityLab(item.config.variants[i].model, p)
    case 'polePlacement':
      return feedbackLab(item.config.variants[i].model, p, n)
    case 'observer':
      return observerLab(p, n)
    case 'lyapunov':
      return lyapunovLab(p, options, n)
    case 'canonicalForm':
      return canonicalLab(item.config.variants[i].model, p)
  }
}
export type ComputedView = ReturnType<typeof evaluateItem>
