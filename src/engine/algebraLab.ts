import type { ModelsByKind, Parameters, Point, Point3 } from '../types'
import {
  addMatrix,
  determinant,
  eigen2,
  identity,
  inverse,
  matVec,
  matrix,
  multiply,
  quadraticForm,
  rank,
  solveLinearSystem,
  transformGrid,
  transpose,
} from './linearAlgebra'
import { contourGrid, surfaceGrid } from './mathEval'

export const matrix2 = (p: Parameters) => [
  [p.a, p.b],
  [p.c, p.d],
]
export function transformationLab(model: ModelsByKind['matrix2d'], p: Parameters) {
  if (model === 'transform2') {
    const A = matrix2(p)
    return { kind: 'transform2' as const, A, rank: rank(A), det: determinant(A), ...transformGrid(A) }
  }
  const A = matrix(3, 3, (i, j) => p['abcdefghi'[3 * i + j]])
  const vertices: Point3[] = Array.from({ length: 8 }, (_, i) => {
    const [x, y, z] = matVec(A, [i & 1, (i >> 1) & 1, (i >> 2) & 1])
    return { x, y, z }
  })
  const edges = vertices.flatMap((p, i) =>
    [1, 2, 4].flatMap((bit) => (i & bit ? [] : [[p, vertices[i | bit]]])),
  )
  const det = determinant(A)
  return {
    kind: 'transform3' as const,
    A,
    rank: rank(A),
    det,
    volume: Math.abs(det),
    orientation: Math.sign(det),
    vertices,
    edges,
  }
}
export function eigenLab(model: ModelsByKind['eigen2d'], p: Parameters) {
  const A =
      model === 'orthogonal'
        ? [
            [p.a, p.b],
            [p.b, p.d],
          ]
        : matrix2(p),
    eigen = eigen2(A)
  const basis =
    model === 'orthogonal'
      ? quadraticForm(p.a, p.b, p.d).axes
      : eigen.diagonalizableOverR
        ? transpose(eigen.vectors.map((v) => v.map((z) => z.re)))
        : null
  const inv = basis ? inverse(basis) : null
  const diagonal = inv && basis ? multiply(multiply(inv, A), basis) : null
  // (A-lambda I)w=v for a generalized eigenvector at a defective real root.
  const v = eigen.vectors[0].map((z) => z.re)
  const chain =
    !basis && !eigen.values[0].im
      ? solveLinearSystem(addMatrix(A, identity(2), -eigen.values[0].re), v).particular
      : null
  return { kind: 'eigen' as const, A, eigen, basis, diagonal, chain }
}
export function quadraticLab(p: Parameters, size?: number) {
  const analysis = quadraticForm(p.a, p.b, p.d)
  const value = (x: number, y: number) => p.a * x * x + 2 * p.b * x * y + p.d * y * y
  const surface = surfaceGrid(value, [-3, 3], [-3, 3], size ?? 55)
  const contourSamples = size === undefined ? surfaceGrid(value, [-3, 3], [-3, 3], 81) : surface
  return {
    kind: 'quadratic' as const,
    analysis,
    surface,
    contours: [-2, -1, 0, 1, 2].map((level) => ({ level, segments: contourGrid(contourSamples, level) })),
  }
}
export function systemLab(model: ModelsByKind['linearSystem'], p: Parameters) {
  const A = matrix2(p),
    b = model === 'homogeneous' ? [0, 0] : [p.u, p.v]
  const lines = A.map(([a, c], i) => {
    const norm = a * a + c * c
    if (!norm) return { equation: b[i] === 0 ? 'all' : 'empty', points: [] as Point[] }
    const x = (a * b[i]) / norm,
      y = (c * b[i]) / norm,
      k = 5 / Math.sqrt(norm)
    return {
      equation: 'line',
      points: [
        { x: x - k * c, y: y + k * a },
        { x: x + k * c, y: y - k * a },
      ],
    }
  })
  const den = determinant(A),
    numerators = [0, 1].map((j) => determinant(A.map((r, i) => r.map((v, k) => (k === j ? b[i] : v)))))
  const cramer = { den, numerators, solution: den ? numerators.map((v) => v / den) : null }
  return { kind: 'linearSystem' as const, A, b, lines, cramer, solution: solveLinearSystem(A, b) }
}
