import type { EvaluationOptions, ModelsByKind, Parameters, StateSpace } from '../types'
import { complex, polyMul, polynomialRoots } from './complex'
import { addMatrix, determinant, eigen2, matVec, multiply, normInf, transpose } from './linearAlgebra'
import {
  analyzeReachability,
  canonicalForm,
  energy,
  lyapunov2,
  observerGain,
  outer,
  phasePortrait,
  placePoles,
  transitionSamples,
} from './stateSpace'
import { simulateLti, canonicalRealization } from './timeResponse'
import { matrix2 } from './algebraLab'
import { contourGrid, surfaceGrid } from './mathEval'

export function stateMatrix(p: Parameters) {
  if ('sigma' in p)
    return [
      [p.sigma, -p.omega],
      [p.omega, p.sigma],
    ]
  if ('lambda' in p)
    return [
      [p.lambda, p.j],
      [0, p.lambda2 ?? p.lambda],
    ]
  return matrix2(p)
}
const stateSystem = (p: Parameters): StateSpace => ({
  A: stateMatrix(p),
  B: [p.b1, p.b2],
  C: [p.c1, p.c2],
  D: 0,
})
export function phaseLab(p: Parameters, n: number, end = 4) {
  const A = stateMatrix(p)
  return {
    kind: 'phase' as const,
    A,
    ...phasePortrait(
      A,
      [
        { x: p.x1, y: p.x2 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 0, y: -1 },
        { x: -1, y: 1 },
      ],
      end,
      n,
    ),
  }
}
export function transitionLab(p: Parameters, n: number) {
  const A = stateMatrix(p),
    samples = transitionSamples(A, 4, n)
  const elements = A.flatMap((r, i) =>
    r.map((_, j) => ({ row: i, col: j, points: samples.map(({ t, phi }) => ({ x: t, y: phi[i][j] })) })),
  )
  return { kind: 'transition' as const, A, samples, elements }
}
export function reachabilityLab(model: ModelsByKind['controllability'], p: Parameters) {
  const system = stateSystem(p)
  return { kind: 'reachability' as const, focus: model, system, ...analyzeReachability(system) }
}
export function feedbackLab(model: ModelsByKind['polePlacement'], p: Parameters, n: number) {
  const sys = stateSystem(p),
    initial = [p.x1, p.x2],
    opts = { initial, end: 4, samples: n, input: () => 0 }
  const desired =
    model === 'poles' ? [complex(p.p1), complex(p.p2)] : polynomialRoots([1, 2 * p.zeta * p.wn, p.wn * p.wn])
  const K = placePoles(sys.A, sys.B, desired),
    closed = K ? addMatrix(sys.A, outer(sys.B, K), -1) : null
  return {
    kind: 'feedback' as const,
    system: sys,
    K,
    desired,
    closed,
    openPoles: eigen2(sys.A).values,
    closedPoles: closed ? eigen2(closed).values : null,
    openResponse: simulateLti(sys, opts).samples,
    closedResponse: closed ? simulateLti({ ...sys, A: closed }, opts).samples : null,
  }
}
export function observerLab(p: Parameters, n: number) {
  const sys = stateSystem(p),
    L = observerGain(sys.A, sys.C, [p.p1, p.p2]),
    initial = [p.x1, p.x2]
  const truth = simulateLti(sys, { initial, samples: n, end: 4 }).samples
  const errorMatrix = L ? addMatrix(sys.A, outer(L, sys.C), -1) : null
  const e0 = [p.x1 - p.h1, p.x2 - p.h2]
  const estimates = errorMatrix
    ? transitionSamples(errorMatrix, 4, n).map(({ t, phi }, i) => {
        const error = matVec(phi, e0),
          state = truth[i].state.map((x, j) => x - error[j])
        return { t, state, error }
      })
    : null
  return { kind: 'observer' as const, system: sys, L, errorMatrix, truth, estimates }
}
export function lyapunovLab(p: Parameters, options: EvaluationOptions, n: number) {
  const A = stateMatrix(p),
    Q = [
      [p.q1, 0],
      [0, p.q2],
    ],
    P = lyapunov2(A, Q)
  const trajectory = transitionSamples(A, 4, n).map(({ t, phi }) => ({ t, x: matVec(phi, [p.x1, p.x2]) }))
  const derivative = P ? addMatrix(multiply(transpose(A), P), multiply(P, A)) : null
  const series =
    P && derivative
      ? trajectory.map(({ t, x }) => ({ t, x, V: energy(P, x), dV: energy(derivative, x) }))
      : null
  const grid = P ? surfaceGrid((x, y) => energy(P, [x, y]), [-3, 3], [-3, 3], options.gridSize ?? 81) : null
  return {
    kind: 'lyapunov' as const,
    A,
    Q,
    P,
    trajectory,
    series,
    positiveDefinite: !!P && P[0][0] > 0 && determinant(P) > 0,
    residual: derivative ? normInf(addMatrix(derivative, Q)) : null,
    contours: grid ? [0.25, 1, 2, 4].map((level) => ({ level, segments: contourGrid(grid, level) })) : [],
  }
}
export function canonicalLab(model: ModelsByKind['canonicalForm'], p: Parameters) {
  const tf = { num: [p.n1, p.n0], den: polyMul([1, -p.p1], [1, -p.p2]) }
  return {
    kind: 'canonical' as const,
    form: model,
    tf,
    reference: canonicalRealization(tf),
    system: canonicalForm(tf, model),
  }
}
