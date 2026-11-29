import type { Complex, Matrix, Point, StateSpace, TransferFunction } from '../types'
import { complex, cadd, cmul, polynomialRoots } from './complex'
import {
  addMatrix,
  determinant,
  dot,
  eigen2,
  identity,
  inverse,
  matrix,
  matrixExp,
  matVec,
  multiply,
  rank,
  solveLinearSystem,
  transpose,
} from './linearAlgebra'
import { linspace } from './mathEval'
import { canonicalRealization } from './timeResponse'

export function controllabilityMatrix(a: Matrix, b: number[]) {
  const columns = [b]
  while (columns.length < a.length) columns.push(matVec(a, columns[columns.length - 1]))
  return transpose(columns)
}
export const observabilityMatrix = (a: Matrix, c: number[]) =>
  transpose(controllabilityMatrix(transpose(a), c))
/** Faddeev–LeVerrier coefficients, descending and monic. */
export function characteristicPolynomial(a: Matrix) {
  const n = a.length,
    eye = identity(n),
    coeff = [1]
  let b = eye
  for (let i = 1; i <= n; i++) {
    const ab = multiply(a, b),
      c = -ab.reduce((s, row, k) => s + row[k], 0) / i
    coeff.push(c)
    b = addMatrix(ab, eye, c)
  }
  return coeff
}
/** Rank over C via the real representation [[Re,-Im],[Im,Re]]. */
function pbhRank(a: Matrix, b: number[], lambda: Complex) {
  const n = a.length,
    m = n + 1
  const re = matrix(n, m, (i, j) => (j === n ? b[i] : (i === j ? lambda.re : 0) - a[i][j]))
  const im = matrix(n, m, (i, j) => (i === j ? lambda.im : 0))
  const block = matrix(2 * n, 2 * m, (i, j) =>
    i < n ? (j < m ? re[i][j] : -im[i][j - m]) : j < m ? im[i - n][j] : re[i - n][j - m],
  )
  return rank(block, 1e-8 * Math.max(1, ...block.flat().map(Math.abs))) / 2
}
export function analyzeReachability(sys: StateSpace) {
  const { A, B, C } = sys,
    Qc = controllabilityMatrix(A, B),
    Qo = observabilityMatrix(A, C),
    n = A.length
  const rc = rank(Qc),
    ro = rank(Qo)
  const pbh = polynomialRoots(characteristicPolynomial(A)).map((lambda) => ({
    lambda,
    controlRank: pbhRank(A, B, lambda),
    observeRank: pbhRank(transpose(A), C, lambda),
  }))
  return {
    Qc,
    Qo,
    controlRank: rc,
    observeRank: ro,
    detQc: determinant(Qc),
    detQo: determinant(Qo),
    controllable: rc === n,
    observable: ro === n,
    pbh,
  }
}
export function placePoles(a: Matrix, b: number[], poles: (number | Complex)[]): number[] | null {
  if (poles.length !== a.length) throw new RangeError('Expected one pole for each state')
  const n = a.length,
    inv = inverse(controllabilityMatrix(a, b))
  if (!inv) return null
  let coeff = [complex(1)]
  for (const pole of poles) {
    const z = typeof pole === 'number' ? complex(-pole) : complex(-pole.re, -pole.im)
    const next = Array.from({ length: coeff.length + 1 }, () => complex(0))
    coeff.forEach((c, i) => {
      next[i] = cadd(next[i], c)
      next[i + 1] = cadd(next[i + 1], cmul(c, z))
    })
    coeff = next
  }
  if (coeff.some((c) => Math.abs(c.im) > 1e-9))
    throw new RangeError('Real gains require conjugate pole pairs')
  const eye = identity(n)
  let phi = eye
  for (const c of coeff.slice(1)) phi = addMatrix(multiply(phi, a), eye, c.re)
  return multiply([inv[n - 1]], phi)[0]
}
export const observerGain = (a: Matrix, c: number[], poles: (number | Complex)[]) =>
  placePoles(transpose(a), c, poles)
export const outer = (u: number[], v: number[]) => matrix(u.length, v.length, (i, j) => u[i] * v[j])
export function lyapunov2(a: Matrix, q: Matrix = identity(2)): Matrix | null {
  if (
    a.length !== 2 ||
    a.some((r) => r.length !== 2) ||
    q.length !== 2 ||
    q.some((r) => r.length !== 2) ||
    q[0][1] !== q[1][0]
  )
    throw new RangeError('Expected a 2×2 system with symmetric Q')
  const [[u, v], [w, z]] = a
  const sol = solveLinearSystem(
    [
      [2 * u, 2 * w, 0],
      [v, u + z, w],
      [0, 2 * v, 2 * z],
    ],
    [-q[0][0], -q[0][1], -q[1][1]],
  )
  if (sol.kind !== 'unique' || !sol.particular) return null
  const [p, h, r] = sol.particular
  return [
    [p, h],
    [h, r],
  ]
}
export function classifyEquilibrium(a: Matrix) {
  const { trace, determinant: det } = eigen2(a),
    disc = trace * trace - 4 * det
  const scale = Math.max(...a.flat().map(Math.abs)),
    eps = 1e-10 * scale ** 2
  if (Math.abs(det) <= eps) return scale === 0 ? 'plane-of-equilibria' : 'line-of-equilibria'
  if (det < 0) return 'saddle'
  const prefix = trace < 0 ? 'stable' : 'unstable'
  if (disc < -eps) return Math.abs(trace) < 1e-10 * scale ? 'center' : prefix + '-focus'
  if (disc > eps) return prefix + '-node'
  const scalar = Math.abs(a[0][0] - a[1][1]) + Math.abs(a[0][1]) + Math.abs(a[1][0]) < 1e-10 * scale
  return prefix + (scalar ? '-star-node' : '-defective-node')
}
export function transitionSamples(a: Matrix, end = 4, samples = 401) {
  const times = linspace(0, end, samples)
  const step = matrixExp(a, times[1])
  let phi = identity(a.length)
  return times.map((t, i) => {
    // exp(A(t+h)) = exp(Ah) exp(At). Re-anchor periodically to bound roundoff.
    if (i > 0) phi = i % 32 === 0 ? matrixExp(a, t) : multiply(step, phi)
    return { t, phi }
  })
}
export function phasePortrait(
  a: Matrix,
  initials: Point[] = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 },
  ],
  end = 4,
  samples = 401,
) {
  const vectorField = linspace(-2, 2, 11).flatMap((x) =>
    linspace(-2, 2, 11).map((y) => {
      const [dx, dy] = matVec(a, [x, y])
      return { x, y, dx, dy }
    }),
  )
  const transitions = transitionSamples(a, end, samples)
  const trajectories = initials.map((p) =>
    transitions.map(({ t, phi }) => {
      const [x, y] = matVec(phi, [p.x, p.y])
      return { t, x, y }
    }),
  )
  return { type: classifyEquilibrium(a), vectorField, trajectories, eigen: eigen2(a) }
}
export const energy = (p: Matrix, x: number[]) => dot(x, matVec(p, x))
/** Forms of a monic 2nd-order proper TF. Real modal form requires distinct real roots;
 * a real Jordan block requires a repeated real root. */
export function canonicalForm(
  tf: TransferFunction,
  form: 'companion' | 'observable' | 'modal' | 'jordan',
): StateSpace | null {
  const sys = canonicalRealization(tf),
    { A, B, C, D } = sys
  if (A.length !== 2) throw new RangeError('Second-order transfer required')
  if (form === 'companion') return sys
  if (form === 'observable') return { A: transpose(A), B: C, C: B, D }
  const [u, v] = polynomialRoots(tf.den)
  if (u.im || v.im) return null
  if (form === 'modal' || (form === 'jordan' && u.re !== v.re)) {
    if (u.re === v.re) {
      // A canceled repeated pole admits a nonminimal diagonal realization.
      if (Math.abs(C[0] + u.re * C[1]) > 1e-12 * Math.max(1, Math.abs(C[0]), Math.abs(u.re * C[1])))
        return null
      return {
        A: [
          [u.re, 0],
          [0, u.re],
        ],
        B: [1, 0],
        C: [C[1], 0],
        D,
      }
    }
    const residue = (r: number, s: number) => (C[1] * r + C[0]) / (r - s)
    return {
      A: [
        [u.re, 0],
        [0, v.re],
      ],
      B: [1, 1],
      C: [residue(u.re, v.re), residue(v.re, u.re)],
      D,
    }
  }
  if (Math.abs(u.re - v.re) > 1e-9) return null
  return {
    A: [
      [u.re, 1],
      [0, u.re],
    ],
    B: [0, 1],
    C: [C[0] + u.re * C[1], C[1]],
    D,
  }
}
