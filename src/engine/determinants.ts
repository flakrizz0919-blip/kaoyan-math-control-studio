import type { DeterminantModel, Matrix } from '../types'
import {
  matrix,
  determinant,
  determinantExact,
  identity,
  multiply,
  addMatrix,
  transpose,
  adjugate,
  inverse,
  scaleMatrix,
  gramSchmidt,
} from './matrix'
import { complex, cmul, cexp, cadd } from './complex'

const product = (values: number[]) => values.reduce((p, x) => p * x, 1)
export const vandermonde = (nodes: number[]) => matrix(nodes.length, nodes.length, (i, j) => nodes[i] ** j)
export const vandermondeValue = (nodes: number[]) =>
  product(nodes.flatMap((x, i) => nodes.slice(i + 1).map((y) => y - x)))
export function arrowheadValue(center: number, diagonal: number[], row: number[], column: number[]) {
  return (
    center * product(diagonal) -
    diagonal.reduce((s, _, i) => s + row[i] * column[i] * product(diagonal.filter((_, j) => j !== i)), 0)
  )
}
export function tridiagonalValue(n: number, a: number, b: number, c: number) {
  // Match k disjoint adjacent pairs, with n-2k unmatched diagonal entries.
  let sum = 0,
    choose = 1
  for (let k = 0; k <= Math.floor(n / 2); k++) {
    if (k) choose *= ((n - 2 * k + 2) * (n - 2 * k + 1)) / (k * (n - k + 1))
    sum += choose * a ** (n - 2 * k) * (-b * c) ** k
  }
  return sum
}
export interface IdentityCheck {
  label: string
  left: number | null
  right: number | null
}
export function determinantLab(model: DeterminantModel, n: number, a = 2, b = 1, c = -1, expandRow = 1) {
  if (!Number.isInteger(n) || n < 1 || n > 12) throw new RangeError('Order must be 1–12')
  const diag = Array.from({ length: n }, (_, i) => a + i)
  let entries: Matrix, analytical: number
  const checks: IdentityCheck[] = []
  const auxiliaryMatrices: Record<string, Matrix> = {}
  const expansion: {
    row: number
    column: number
    entry: number
    minor: number
    cofactor: number
    term: number
  }[] = []
  switch (model) {
    case 'upper':
    case 'lower':
    case 'anti': {
      entries = matrix(n, n, (i, j) => {
        const k = model === 'anti' ? n - 1 - j : j
        return i === k ? diag[i] : (model === 'lower' ? i > k : i < k) ? b : 0
      })
      analytical = product(diag) * (model === 'anti' ? (-1) ** ((n * (n - 1)) / 2) : 1)
      break
    }
    case 'vandermonde': {
      const nodes = diag.map((_, i) => a + i * b)
      entries = vandermonde(nodes)
      analytical = vandermondeValue(nodes)
      break
    }
    case 'arrowhead': {
      entries = matrix(n, n, (i, j) => (i === j ? diag[i] : i === 0 ? b : j === 0 ? c : 0))
      analytical = arrowheadValue(a, diag.slice(1), Array(n - 1).fill(b), Array(n - 1).fill(c))
      break
    }
    case 'tridiagonal':
    case 'cofactor':
      entries = matrix(n, n, (i, j) => (i === j ? a : i === j + 1 ? b : j === i + 1 ? c : 0))
      analytical = tridiagonalValue(n, a, b, c)
      break
    case 'constantTriangle':
      entries = matrix(n, n, (i, j) => (i === j ? a : i < j ? b : c))
      analytical =
        b === c ? (a - b) ** (n - 1) * (a + (n - 1) * b) : (b * (a - c) ** n - c * (a - b) ** n) / (b - c)
      break
    case 'equalSum':
      entries = matrix(n, n, (i, j) => (i === j ? a : 0) + b)
      analytical = a ** (n - 1) * (a + n * b)
      break
    case 'circulant': {
      const row = diag.map((_, i) => (i === 0 ? a : i === 1 ? b : i === n - 1 ? c : 0))
      entries = matrix(n, n, (i, j) => row[(j - i + n) % n])
      analytical = row.reduce(
        (acc, _, k) =>
          cmul(
            acc,
            row.reduce(
              (s, v, j) => cadd(s, cmul(complex(v), cexp(complex(0, (2 * Math.PI * k * j) / n)))),
              complex(0),
            ),
          ),
        complex(1),
      ).re
      break
    }
    case 'blockUpper':
    case 'blockAnti': {
      const r = Math.floor(n / 2),
        s = n - r
      const block = (i: number, j: number) => (i === j ? diag[i] : i < j ? b : 0)
      entries = matrix(n, n, (i, j) => {
        if (model === 'blockUpper') return i < r && j >= r ? c : block(i, j)
        if (i < r && j >= s) return block(i, j - s)
        if (i >= r && j < s) return block(i, j + r)
        return 0
      })
      analytical = product(diag) * (model === 'blockAnti' ? (-1) ** (r * s) : 1)
      break
    }
    case 'rankOne': {
      const u = diag,
        v = diag.map((_, i) => b + c * i)
      entries = matrix(n, n, (i, j) => Number(i === j) + u[i] * v[j])
      auxiliaryMatrices.u = u.map((x) => [x])
      auxiliaryMatrices.vT = [v]
      auxiliaryMatrices.bordered = [...identity(n).map((r, i) => [...r, u[i]]), [...v.map((x) => -x), 1]]
      analytical = 1 + u.reduce((s, x, i) => s + x * v[i], 0)
      break
    }
    case 'identities': {
      entries = matrix(n, n, (i, j) => (i === j ? diag[i] : i === j + 1 ? b : 0))
      const B = matrix(n, n, (i, j) => (i === j ? i + 1 : i < j ? c : 0)),
        det = product(diag),
        inv = inverse(entries)
      Object.assign(auxiliaryMatrices, {
        B,
        AB: multiply(entries, B),
        kA: scaleMatrix(entries, b),
        adjugate: adjugate(entries),
      })
      if (inv) auxiliaryMatrices.inverse = inv
      checks.push(
        { label: 'AB', left: determinant(multiply(entries, B)), right: det * determinant(B) },
        { label: 'kA', left: determinant(scaleMatrix(entries, b)), right: b ** n * det },
        { label: 'adj(A)', left: determinant(adjugate(entries)), right: det ** (n - 1) },
        { label: 'inverse', left: inv ? determinant(inv) : null, right: inv ? 1 / det : null },
      )
      analytical = det
      break
    }
    case 'gramSchmidt': {
      const source = identity(n).map((r, i) => r.map((x, j) => x + (i > j ? b / (1 + i - j) : 0)))
      auxiliaryMatrices.source = source
      entries = gramSchmidt(source)
      analytical = 1
      checks.push({ label: '|det Q|', left: Math.abs(determinant(entries)), right: 1 })
      break
    }
    case 'skewSymmetric': {
      entries = matrix(n, n, (i, j) => (i === j ? 0 : i < j ? a : -a))
      analytical = n % 2 === 1 ? 0 : a ** n
      const trans = transpose(entries)
      auxiliaryMatrices.transpose = trans
      checks.push({ label: '|Aᵀ| = (-1)ⁿ|A|', left: determinant(trans), right: (-1) ** n * analytical })
      break
    }
    case 'schurComplement': {
      const r = Math.max(1, Math.floor(n / 2)),
        s = n - r
      const A = matrix(r, r, (i, j) => (i === j ? a + i : i < j ? 1 : 0))
      const B = matrix(r, s, () => b)
      const C = matrix(s, r, () => c)
      const D = matrix(s, s, (i, j) => (i === j ? a + r + i : 0))
      entries = matrix(n, n, (i, j) =>
        i < r ? (j < r ? A[i][j] : B[i][j - r]) : j < r ? C[i - r][j] : D[i - r][j - r],
      )
      const invA = inverse(A)
      if (invA) {
        const schur = addMatrix(D, multiply(multiply(C, invA), B), -1)
        const detA = determinant(A)
        const detSchur = determinant(schur)
        analytical = detA * detSchur
        Object.assign(auxiliaryMatrices, { A, B, C, D, schur })
        checks.push({ label: '|A|·|D-CA⁻¹B|', left: determinant(entries), right: analytical })
      } else {
        analytical = determinant(entries)
        Object.assign(auxiliaryMatrices, { A, B, C, D })
      }
      break
    }
  }
  if (model === 'cofactor') {
    const row = Math.max(0, Math.min(n - 1, Math.round(expandRow) - 1))
    for (let column = 0; column < n; column++) {
      const minor = determinant(
        entries.filter((_, i) => i !== row).map((r) => r.filter((_, j) => j !== column)),
      )
      const entry = entries[row][column],
        cofactor = (-1) ** (row + column) * minor
      expansion.push({ row, column, entry, minor, cofactor, term: entry * cofactor })
    }
    checks.push({ label: 'Laplace', left: expansion.reduce((s, v) => s + v.term, 0), right: analytical })
  }
  return {
    entries,
    analytical,
    numerical: determinant(entries),
    exactInteger: entries.every((r) => r.every(Number.isSafeInteger))
      ? determinantExact(entries).toString()
      : null,
    checks,
    auxiliaryMatrices,
    expansion,
  }
}
