import type { Matrix, Point } from '../types'
import { complex, polynomialRoots, cabs } from './complex'

export function matrix(rows: number, cols: number, entry: (i: number, j: number) => number): Matrix {
  return Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => entry(i, j)))
}
function shape(a: Matrix): [number, number] {
  const n = a[0]?.length ?? 0
  if (a.some((r) => r.length !== n || r.some((x) => !Number.isFinite(x))))
    throw new RangeError('Expected a finite rectangular matrix')
  return [a.length, n]
}
function square(a: Matrix) {
  const [r, c] = shape(a)
  if (r !== c) throw new RangeError('Expected a square matrix')
  return r
}
export const identity = (n: number) => matrix(n, n, (i, j) => +(i === j))
export const transpose = (a: Matrix) => matrix(a[0]?.length ?? 0, a.length, (i, j) => a[j][i])
export const scaleMatrix = (a: Matrix, k: number) => a.map((r) => r.map((x) => k * x))
export function addMatrix(a: Matrix, b: Matrix, scale = 1) {
  const [m, n] = shape(a),
    [r, c] = shape(b)
  if (m !== r || n !== c) throw new RangeError('Addition requires matching shapes')
  return matrix(m, n, (i, j) => a[i][j] + scale * b[i][j])
}
export const dot = (a: number[], b: number[]) => a.reduce((v, x, i) => v + x * b[i], 0)
export const matVec = (a: Matrix, x: number[]) => {
  if (a.length && a[0].length !== x.length) throw new RangeError('Vector length mismatch')
  return a.map((r) => dot(r, x))
}
export function multiply(a: Matrix, b: Matrix) {
  const [m, k] = shape(a),
    [r, n] = shape(b)
  if (k !== r) throw new RangeError('Incompatible matrix product')
  const cols = transpose(b)
  return matrix(m, n, (i, j) => dot(a[i], cols[j]))
}
export const normInf = (a: Matrix) => Math.max(0, ...a.map((r) => r.reduce((s, x) => s + Math.abs(x), 0)))
function pivot(a: Matrix, row: number, col: number) {
  let best = row
  for (let i = row + 1; i < a.length; i++) if (Math.abs(a[i][col]) > Math.abs(a[best][col])) best = i
  return best
}
/** Partial-pivot LU in floating point. Use determinantExact for integer arithmetic. */
export function determinant(input: Matrix): number {
  const n = square(input),
    a = input.map((row) => [...row])
  let det = 1
  for (let j = 0; j < n; j++) {
    const k = pivot(a, j, j)
    if (a[k][j] === 0) return 0
    if (k !== j) {
      ;[a[k], a[j]] = [a[j], a[k]]
      det = -det
    }
    det *= a[j][j]
    for (let i = j + 1; i < n; i++) {
      const factor = a[i][j] / a[j][j]
      for (let c = j + 1; c < n; c++) a[i][c] -= factor * a[j][c]
    }
  }
  return det
}
/** Fraction-free Bareiss elimination. Accept bigint to preserve integers beyond Number.MAX_SAFE_INTEGER. */
export function determinantExact(input: (number | bigint)[][]): bigint {
  const n = input.length
  if (!n) return 1n
  if (input.some((r) => r.length !== n)) throw new RangeError('Expected a square matrix')
  const a = input.map((r) =>
    r.map((x) => {
      if (typeof x === 'number' && !Number.isSafeInteger(x))
        throw new RangeError('Expected exact integer entries')
      return BigInt(x)
    }),
  )
  let divisor = 1n,
    sign = 1n
  for (let j = 0; j < n - 1; j++) {
    const k = a.findIndex((r, i) => i >= j && r[j] !== 0n)
    if (k < 0) return 0n
    if (k !== j) {
      ;[a[j], a[k]] = [a[k], a[j]]
      sign = -sign
    }
    for (let i = j + 1; i < n; i++)
      for (let c = j + 1; c < n; c++) a[i][c] = (a[i][c] * a[j][j] - a[i][j] * a[j][c]) / divisor
    divisor = a[j][j]
  }
  return sign * a[n - 1][n - 1]
}
export function rref(input: Matrix, columns = input[0]?.length ?? 0, tolerance?: number) {
  const [m, n] = shape(input),
    a = input.map((r) => [...r]),
    pivots: number[] = []
  const eps =
    tolerance ?? 1e-12 * Math.max(...input.map((r) => Math.max(0, ...r.slice(0, columns).map(Math.abs))), 0)
  for (let j = 0; j < columns && pivots.length < m; j++) {
    const i = pivots.length,
      k = pivot(a, i, j)
    if (Math.abs(a[k][j]) <= eps) continue
    ;[a[i], a[k]] = [a[k], a[i]]
    const d = a[i][j]
    for (let c = 0; c < n; c++) a[i][c] /= d
    for (let row = 0; row < m; row++)
      if (row !== i) {
        const factor = a[row][j]
        for (let c = 0; c < n; c++) a[row][c] -= factor * a[i][c]
      }
    pivots.push(j)
  }
  return { matrix: a, pivots }
}
export const rank = (a: Matrix, tolerance?: number) => rref(a, undefined, tolerance).pivots.length
export function inverse(a: Matrix): Matrix | null {
  const n = square(a),
    eye = identity(n)
  const reduced = rref(
    a.map((r, i) => [...r, ...eye[i]]),
    n,
  )
  return reduced.pivots.length === n ? reduced.matrix.map((r) => r.slice(n)) : null
}
export function adjugate(a: Matrix) {
  const n = square(a)
  return matrix(
    n,
    n,
    (i, j) =>
      (-1) ** (i + j) * determinant(a.filter((_, r) => r !== j).map((row) => row.filter((_, c) => c !== i))),
  )
}
export function solveLinearSystem(a: Matrix, b: number[]) {
  const [m, n] = shape(a)
  if (m !== b.length) throw new RangeError('Right hand side length mismatch')
  const aug = a.map((r, i) => [...r, b[i]]),
    { matrix: reduced, pivots } = rref(aug, n)
  const free = Array.from({ length: n }, (_, i) => i).filter((i) => !pivots.includes(i))
  const nullspace = free.map((col) => {
    const v = Array<number>(n).fill(0)
    v[col] = 1
    pivots.forEach((p, i) => {
      v[p] = -reduced[i][col]
    })
    return v
  })
  const inconsistent = reduced
    .slice(pivots.length)
    .some((r) => Math.abs(r[n]) > 1e-11 * Math.max(...b.map(Math.abs), 0))
  const kind = inconsistent ? ('none' as const) : free.length ? ('infinite' as const) : ('unique' as const)
  const particular = Array<number>(n).fill(0)
  pivots.forEach((p, i) => {
    particular[p] = reduced[i][n]
  })
  return {
    kind,
    rank: pivots.length,
    augmentedRank: pivots.length + Number(inconsistent),
    particular: inconsistent ? null : particular,
    nullspace,
    reduced,
  }
}
export function eigen2(a: Matrix) {
  if (square(a) !== 2) throw new RangeError('Expected 2×2')
  const [[u, v], [w, z]] = a,
    trace = u + z,
    det = u * z - v * w
  const values = polynomialRoots([1, -trace, det])
  const scalar = u === z && v === 0 && w === 0
  const vectors = values.map((l, i) => {
    if (scalar) return [complex(+(i === 0)), complex(+(i === 1))]
    const p = [complex(v), complex(l.re - u, l.im)],
      q = [complex(l.re - z, l.im), complex(w)]
    const best = Math.hypot(...p.map(cabs)) >= Math.hypot(...q.map(cabs)) ? p : q
    const length = Math.hypot(...best.map(cabs))
    return best.map((x) => complex(x.re / length, x.im / length))
  })
  const repeated = values[0].re === values[1].re && values[0].im === values[1].im
  return {
    values,
    vectors,
    trace,
    determinant: det,
    diagonalizableOverR: values[0].im === 0 && (!repeated || scalar),
    geometricMultiplicity: repeated && scalar ? 2 : 1,
  }
}
/** Scaling and squaring with a Taylor series on a scaled matrix of norm <= 1/2. */
export function matrixExp(a: Matrix, t = 1): Matrix {
  const n = square(a),
    s = Math.max(0, Math.ceil(Math.log2(normInf(a) * Math.abs(t) * 2)) || 0)
  const x = scaleMatrix(a, t / 2 ** s)
  let sum = identity(n),
    term = identity(n)
  for (let k = 1; k <= 40; k++) {
    term = scaleMatrix(multiply(term, x), 1 / k)
    sum = addMatrix(sum, term)
    if (normInf(term) < 1e-16) break
  }
  for (let i = 0; i < s; i++) sum = multiply(sum, sum)
  return sum
}
export function quadraticForm(a: number, b: number, c: number) {
  const angle = Math.atan2(2 * b, a - c) / 2,
    mid = (a + c) / 2,
    radius = Math.hypot((a - c) / 2, b)
  const eigenvalues = [mid + radius, mid - radius],
    eps = 1e-12 * Math.max(Math.abs(mid), radius)
  const p = eigenvalues.filter((x) => x > eps).length,
    q = eigenvalues.filter((x) => x < -eps).length
  const definiteness =
    p === 2
      ? 'positive'
      : q === 2
        ? 'negative'
        : p && q
          ? 'indefinite'
          : p
            ? 'semipositive'
            : q
              ? 'seminegative'
              : 'zero'
  return {
    matrix: [
      [a, b],
      [b, c],
    ],
    eigenvalues,
    inertia: { p, q, zero: 2 - p - q },
    definiteness,
    angle,
    axes: [
      [Math.cos(angle), -Math.sin(angle)],
      [Math.sin(angle), Math.cos(angle)],
    ],
  }
}
export function transformGrid(a: Matrix, extent = 2) {
  const apply = (x: number, y: number): Point => {
    const v = matVec(a, [x, y])
    return { x: v[0], y: v[1] }
  }
  const lines: Point[][] = []
  for (let k = -extent; k <= extent; k++)
    lines.push([apply(k, -extent), apply(k, extent)], [apply(-extent, k), apply(extent, k)])
  const unitSquare = [apply(0, 0), apply(1, 0), apply(1, 1), apply(0, 1), apply(0, 0)]
  return { lines, unitSquare, area: Math.abs(determinant(a)), orientation: Math.sign(determinant(a)) }
}
export function gramSchmidt(a: Matrix) {
  const basis: number[][] = []
  for (const col of transpose(a)) {
    let w = [...col]
    for (const u of basis) {
      const k = dot(w, u)
      w = w.map((x, i) => x - k * u[i])
    }
    const length = Math.hypot(...w)
    if (length > 1e-12 * Math.hypot(...col)) basis.push(w.map((x) => x / length))
  }
  return transpose(basis)
}
