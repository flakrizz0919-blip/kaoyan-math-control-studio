/** Serializable catalog contract. Every model key has a computation in src/engine. */
export type SubjectId = 'math2-calculus' | 'math2-linalg' | 'auto-control' | 'linear-control'
/** Editorial study priority, shared by search facets and the audit inventory. */
export type ExamFrequency = 'high' | 'core' | 'extended'
export type Range = [number, number]
export type Parameters = Record<string, number>

/** Slider and animation metadata. Bounds are inclusive. Values are snapped relative to min. */
export interface ParamDef {
  key: string
  label: string
  symbol: string
  min: number
  max: number
  step: number
  defaultValue: number
  unit?: string
  description?: string
  animatable?: boolean
}

export type CartesianModel =
  | 'power'
  | 'rationalPower'
  | 'exp'
  | 'naturalExp'
  | 'log'
  | 'naturalLog'
  | 'sin'
  | 'cos'
  | 'tan'
  | 'cot'
  | 'sec'
  | 'csc'
  | 'asin'
  | 'acos'
  | 'atan'
  | 'acot'
  | 'sinh'
  | 'cosh'
  | 'tanh'
  | 'asinh'
  | 'acosh'
  | 'atanh'
  | 'abs'
  | 'sign'
  | 'floor'
  | 'fraction'
  | 'gaussian'
  | 'oscillation'
  | 'dirichlet'
  | 'thomae'
  | 'gaussianIntegral'
  | 'sincIntegral'
  | 'catenary'
  | 'taylorSin'
  | 'taylorCos'
  | 'taylorExp'
  | 'taylorLog'
  | 'taylorAtan'
  | 'taylorTan'
  | 'taylorPower'
  | 'limitSinc'
  | 'limitEuler'
  | 'limitLog'
  | 'limitCos'
  | 'odeLinear'
  | 'odeSeparable'
  | 'odeSecond'
  | 'odeEuler'
  | 'integralZero'
  | 'integralInfinity'
  | 'powerExpX'
  | 'powerExpInv'
  | 'expInv'
  | 'logisticJump'
  | 'flatBump'
  | 'hook'
  | 'witchRational'
export type DeterminantModel =
  | 'upper'
  | 'lower'
  | 'anti'
  | 'vandermonde'
  | 'arrowhead'
  | 'tridiagonal'
  | 'equalSum'
  | 'circulant'
  | 'blockUpper'
  | 'blockAnti'
  | 'rankOne'
  | 'identities'
  | 'gramSchmidt'
  | 'constantTriangle'
  | 'cofactor'
  | 'skewSymmetric'
  | 'schurComplement'
export type LinkModel =
  | 'gain'
  | 'integrator'
  | 'differentiator'
  | 'lag1'
  | 'lead1'
  | 'oscillator'
  | 'lead2'
  | 'delay'
  | 'allpass'
  | 'firstOrder'
  | 'secondOrder'
  | 'addedZero'
  | 'addedRhpZero'
  | 'addedPole'
  | 'margins'
  | 'nyquist'
  | 'lead'
  | 'lag'
  | 'leadLag'
  | 'pid'
  | 'signals'
  | 'routh'
  | 'steadyError'
export type RootModel = 'twoPoles' | 'threePoles' | 'twoOne' | 'threeOne' | 'positive'
export type NonlinearModel = 'saturation' | 'deadZone' | 'relay' | 'hysteresis' | 'backlash'

export interface ModelsByKind {
  cartesian: CartesianModel
  parametric: 'cycloid' | 'astroid' | 'folium' | 'tractrix'
  polar: 'cardioid' | 'lemniscate' | 'rose' | 'archimedes' | 'logSpiral' | 'conic'
  surface3d:
    | 'paraboloid'
    | 'saddle'
    | 'cone'
    | 'ellipsoid'
    | 'oneSheet'
    | 'twoSheets'
    | 'cylinder'
    | 'limitXY'
    | 'limitParabolic'
    | 'lagrange'
  matrix2d: 'transform2' | 'transform3'
  determinant: DeterminantModel
  eigen2d: 'eigen' | 'similar' | 'orthogonal'
  quadraticForm: 'quadratic'
  linearSystem: 'affine' | 'homogeneous'
  controlSystem: LinkModel
  discreteControl: 'szMap' | 'zoh' | 'jury'
  rootLocus: RootModel
  phasePortrait: 'phase'
  stateTransition: 'transition'
  controllability: 'controllability' | 'observability' | 'pbh'
  polePlacement: 'poles' | 'damping'
  observer: 'observer'
  lyapunov: 'lyapunov'
  canonicalForm: 'companion' | 'observable' | 'modal' | 'jordan'
  nonlinearity: NonlinearModel
}
export type PlotKind = keyof ModelsByKind
export interface DefaultView {
  xRange?: Range
  yRange?: Range
}
export interface Variant<K extends PlotKind> {
  /** Stable computation key. Labels and formulas may be localized independently. */
  model: ModelsByKind[K]
  label: string
  formulaLatex: string
  /** Independent-variable range. For a polar curve this is theta in radians. */
  domain?: Range
  defaultView?: DefaultView
}
export interface ItemConfig<K extends PlotKind> {
  variants: Variant<K>[]
  /** Partial slider overrides. An evaluator applies defaults, preset, then user overrides. */
  presets?: Record<string, Parameters>
}
export interface CatalogMetadata {
  /** Stable across translations, usable in favorites, deep links and relatedIds. */
  id: string
  name: string
  englishName: string
  /** Space-delimited syllables used for full pinyin and initials. */
  pinyin: string
  aliases: string[]
  subject: SubjectId
  category: string
  subCategory?: string
  frequency: ExamFrequency
  tags: string[]
  /** KaTeX input without math delimiters. Variants retain their own formulas. */
  formulaLatex: string
  secondaryFormulasLatex?: string[]
  summary: string
  keyProperties: string[]
  examTips: string[]
  relatedIds?: string[]
  params: ParamDef[]
  defaultView?: DefaultView
}
export type ItemFor<K extends PlotKind> = CatalogMetadata & { plotKind: K; config: ItemConfig<K> }
/** Narrowing plotKind also narrows all selectable models and their configuration. */
export type CatalogItem = { [K in PlotKind]: ItemFor<K> }[PlotKind]
export interface EvaluationOptions {
  /** Zero-based index into config.variants, initially 0. */
  variant?: number
  preset?: string
  samples?: number
  extendParameterDomain?: boolean
  width?: number
  visibleX?: Range
  yBounds?: Range
  gesture?: boolean
  domain?: Range
  /** Resolution per dimension of surfaces and contours. */
  gridSize?: number
}
