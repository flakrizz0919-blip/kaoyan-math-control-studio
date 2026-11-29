import type { Complex, Matrix, StateSpace } from '../types'
import { cabs, complex, polynomialRoots } from './complex'
import { parseConstant } from './expressionParser'
import {
  adjugate, determinant, determinantExact, identity, matrix, matVec, rank, rref,
} from './matrix'
import { phaseLab } from './modernLab'
import { analyzeReachability, characteristicPolynomial, transitionSamples } from './stateSpace'
import { simulateLti } from './timeResponse'

/** Jacobi rotations preserve symmetry and also resolve repeated eigenvalues. */
function symmetricSpectrum(a: Matrix) {
  const n = a.length, work = a.map(row => [...row])
  for (let step = 0; step < 30 * n * n; step++) {
    let p = 0, q = 1
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        if (Math.abs(work[i][j]) > Math.abs(work[p][q])) { p = i; q = j }
    const cross = work[p][q]
    if (Math.abs(cross) < 2 * Number.EPSILON) break
    const tau = (work[q][q] - work[p][p]) / (2 * cross)
    const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.hypot(1, tau))
    const c = 1 / Math.hypot(1, t), s = t * c
    for (let k = 0; k < n; k++) {
      if (k === p || k === q) continue
      const u = work[k][p], v = work[k][q]
      work[k][p] = work[p][k] = c * u - s * v
      work[k][q] = work[q][k] = s * u + c * v
    }
    work[p][p] -= t * cross
    work[q][q] += t * cross
    work[p][q] = work[q][p] = 0
  }
  return work.map((row, i) => row[i]).sort((a, b) => b - a)
}

function spectrum(a: Matrix, symmetric = a.every((row, i) => row.every((v, j) => v === a[j][i])), coefficients?: number[]) {
  const scale = Math.max(...a.flat().map(Math.abs)) || 1
  const unit = a.map(row => row.map(v => v / scale))
  const triangular = a.every((row, i) => row.every((v, j) => j >= i || !v)) ||
    a.every((row, i) => row.every((v, j) => j <= i || !v))
  let roots: Complex[]
  if (triangular) roots = a.map((row, i) => complex(row[i]))
  else if (symmetric) roots = symmetricSpectrum(unit).map(x => complex(x * scale))
  else roots = polynomialRoots(coefficients?.map((v, i) => v / scale ** i) ?? characteristicPolynomial(unit))
      .map(z => complex(z.re * scale, z.im * scale))
  if (!roots.every(z => Number.isFinite(cabs(z)))) throw new RangeError('当前矩阵的特征值超出数值范围')
  return { eigenvalues: roots, symmetric }
}

function integerCharacteristic(a: bigint[][]) {
  const n = a.length, coeff = [1n]
  let b = identity(n).map(row => row.map(BigInt))
  for (let k = 1; k <= n; k++) {
    const ab = a.map(row => row.map((_, j) => row.reduce((sum, v, i) => sum + v * b[i][j], 0n)))
    const c = -ab.reduce((sum, row, i) => sum + row[i], 0n) / BigInt(k)
    coeff.push(c)
    b = ab.map((row, i) => row.map((v, j) => i === j ? v + c : v))
  }
  return coeff.map(Number)
}

/** Fraction-free row reduction preserves pivots even for nearly dependent integer rows. */
function reduceIntegers(a: bigint[][]) {
  const n = a.length
  const aug = a.map((row, i) => [...row, ...identity(n)[i].map(BigInt)])
  const pivots: number[] = []
  let previous = 1n
  for (let col = 0; col < n; col++) {
    const r = pivots.length
    const pivot = aug.findIndex((row, i) => i >= r && row[col] !== 0n)
    if (pivot < 0) continue
    ;[aug[r], aug[pivot]] = [aug[pivot], aug[r]]
    const divisor = aug[r][col]
    for (let i = 0; i < n; i++) {
      if (i === r) continue
      const factor = aug[i][col]
      for (let j = 0; j < 2 * n; j++)
        if (j !== col) aug[i][j] = (divisor * aug[i][j] - factor * aug[r][j]) / previous
      aug[i][col] = 0n
    }
    pivots.push(col)
    previous = divisor
  }
  const reduced = aug.map((row, i) => row.map(value => Number(value) / Number(i < pivots.length ? row[pivots[i]] : 1n)))
  return {
    rank: pivots.length,
    rref: reduced.map(row => row.slice(0, n)),
    inverse: pivots.length === n ? reduced.map(row => row.slice(n)) : null,
  }
}

/** Symmetric elimination by congruence, using only positive rescalings of the Schur complement. */
function integerInertia(a: bigint[][]) {
  let work = a, p = 0, q = 0
  while (work.length) {
    const i = work.findIndex((row, k) => row[k] !== 0n)
    if (i >= 0) {
      const d = work[i][i], sign = d > 0n ? 1n : -1n
      if (d > 0n) p++; else q++
      const rest = work.map((_, k) => k).filter(k => k !== i)
      work = rest.map(k => rest.map(l => sign * (d * work[k][l] - work[k][i] * work[i][l])))
      continue
    }
    const j = work.findIndex(row => row.some(v => v !== 0n))
    if (j < 0) break
    const k = work[j].findIndex(v => v !== 0n), d = work[j][k], sign = d > 0n ? 1n : -1n
    const rest = work.map((_, l) => l).filter(l => l !== j && l !== k)
    work = rest.map(r => rest.map(c => sign * (d * work[r][c] - work[r][j] * work[k][c] - work[r][k] * work[j][c])))
    p++; q++
  }
  return { p, q }
}

function floatingInertia(a: Matrix) {
  // Positive diagonal congruence preserves inertia and gives small independent
  // diagonal entries the same weight as rows with large units.
  const scales = a.map(row => Math.sqrt(Math.max(...row.map(Math.abs))) || 1)
  const normalized = a.map((row, i) => row.map((v, j) => (v / scales[i]) / scales[j]))
  const values = symmetricSpectrum(normalized)
  const tolerance = 12 * a.length * Number.EPSILON * Math.max(...values.map(Math.abs))
  return { p: values.filter(v => v > tolerance).length, q: values.filter(v => v < -tolerance).length }
}

export function analyzeSandboxMatrix(entries: readonly (readonly (string | number)[])[]) {
  const n = entries.length
  if (n < 2 || n > 6 || entries.some(row => row.length !== n)) throw new RangeError('矩阵阶数须为 2 至 6')
  const a = entries.map(row => row.map(value => typeof value === 'number' ? value : parseConstant(value)))
  if (!a.flat().every(v => Number.isFinite(v) && Math.abs(v) <= 1e50))
    throw new RangeError('请输入绝对值不超过 10⁵⁰ 的有限元素')
  const exactEntries = entries.map((row, i) => row.map((v, j) =>
    typeof v === 'string' && /^[+-]?\d+$/.test(v.trim()) ? BigInt(v.trim()) :
    Number.isSafeInteger(a[i][j]) ? BigInt(a[i][j]) : null))
  const integers = exactEntries.every(row => row.every(v => v !== null)) ? exactEntries as bigint[][] : null
  const exactDeterminant = integers ? determinantExact(integers) : null
  const reduction = integers ? reduceIntegers(integers) : (() => {
    // Row scaling keeps a small independent row when other rows have large units.
    const eye = identity(n)
    const normalized = a.map((row, i) => {
      const scale = Math.max(...row.map(Math.abs)) || 1
      return [...row, ...eye[i]].map(v => v / scale)
    })
    const { matrix: reduced, pivots } = rref(normalized, n)
    return { rank: pivots.length, rref: reduced.map(row => row.slice(0, n)),
      inverse: pivots.length === n ? reduced.map(row => row.slice(n)) : null }
  })()
  const coefficients = integers ? integerCharacteristic(integers) : characteristicPolynomial(a)
  const exactSymmetry = integers?.every((row, i) => row.every((v, j) => v === integers[j][i]))
  const { eigenvalues, symmetric } = spectrum(a, exactSymmetry, integers ? coefficients : undefined)
  if (symmetric && exactDeterminant && eigenvalues.length) {
    const ordered = [...eigenvalues].sort((l, r) => cabs(l) - cabs(r))
    const product = ordered.slice(1).reduce((p, z) => p * z.re, 1)
    if (product && cabs(ordered[0]) < 1e-9 * cabs(ordered[n - 1])) ordered[0].re = Number(exactDeterminant) / product
  }
  const { p, q } = !symmetric ? { p: 0, q: 0 } : integers ? integerInertia(integers) : floatingInertia(a)
  const definiteness = p === n ? '正定' : q === n ? '负定' : p && q ? '不定' :
    p ? '半正定' : q ? '半负定' : '零型（半正定且半负定）'
  return {
    matrix: a, ...reduction, determinant: exactDeterminant === null ? determinant(a) : Number(exactDeterminant),
    exactDeterminant, trace: -coefficients[1] || 0,
    adjugate: integers ? matrix(n, n, (i, j) => (-1) ** (i + j) * Number(determinantExact(
      integers.filter((_, r) => r !== j).map(row => row.filter((_, c) => c !== i))
    ))) : adjugate(a),
    characteristicPolynomial: coefficients, eigenvalues, symmetric,
    inertia: symmetric ? { p, q, zero: n - p - q } : null,
    definiteness: symmetric ? definiteness : null,
  }
}

function internalStability(a: Matrix, roots: Complex[]) {
  const tolerance = (z: Complex) => 1e-10 * cabs(z)
  if (roots.some(z => z.re > tolerance(z))) return '不稳定'
  const boundary = roots.filter(z => z.re >= -tolerance(z))
  if (!boundary.length) return '渐近稳定'
  // A Jordan chain on the imaginary axis produces polynomial growth.
  for (const lambda of boundary) {
    const multiplicity = boundary.filter(z => Math.hypot(z.re - lambda.re, z.im - lambda.im) <= tolerance(lambda)).length
    if (multiplicity < 2) continue
    const n = a.length
    const block = matrix(n * 2, n * 2, (i, j) => {
      if ((i < n) === (j < n)) return a[i % n][j % n] - (i % n === j % n ? lambda.re : 0)
      return i % n === j % n ? (i < n ? lambda.im : -lambda.im) : 0
    })
    if (n - rank(block) / 2 < multiplicity) return '不稳定'
  }
  return '临界稳定'
}

export function analyzeSandboxStateSpace(sys: StateSpace) {
  const { A, B, C, D } = sys, n = A.length
  if (![2, 3].includes(n) || A.some(row => row.length !== n) || B.length !== n || C.length !== n)
    throw new RangeError('请按系统阶数填写 A、B、C、D')
  if (![...A.flat(), ...B, ...C, D].every(v => Number.isFinite(v) && Math.abs(v) <= 1e50))
    throw new RangeError('系统矩阵元素须为绝对值不超过 10⁵⁰ 的有限数')
  const { eigenvalues } = spectrum(A)
  const growth = Math.max(0, ...eigenvalues.map(z => z.re))
  const speed = Math.max(1, ...eigenvalues.map(cabs))
  const decay = Math.min(Infinity, ...eigenvalues.filter(z => z.re < 0).map(z => -z.re))
  const end = Math.min(60, Math.max(8, 6 / decay), growth ? 6 / growth : Infinity, 120 / speed)
  const response = simulateLti(sys, { end, samples: 401, maxStep: end / 1200 })
  const phaseEnd = Math.min(end, 4 / Math.max(1, growth))
  const phase = n === 2 ? phaseLab({
    a: A[0][0], b: A[0][1], c: A[1][0], d: A[1][1], x1: 1, x2: 1,
  }, 301, phaseEnd) : null
  const transitions = n === 3 ? transitionSamples(A, phaseEnd, 301) : []
  const projections = n === 3 ? [[1, 1, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0]].map(initial =>
    transitions.map(({ t, phi }) => {
      const [x, y] = matVec(phi, initial)
      return { t, x, y }
    })) : []
  if (!response.samples.every(p => Number.isFinite(p.output)) ||
      ![...(phase?.trajectories ?? []), ...projections].every(line => line.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))))
    throw new RangeError('当前系统轨线超出数值范围')
  return {
    eigenvalues, stability: internalStability(A, eigenvalues), ...analyzeReachability(sys),
    step: response.samples.map(p => ({ x: p.t, y: p.output })), phase, projections,
  }
}
