import { describe, expect, it } from 'vitest'
import { parseTransferText } from '../src/engine/expressionParser'
import { analyzeSandboxMatrix, analyzeSandboxStateSpace } from '../src/engine/sandboxAlgebra'
import { analyzeSandboxTransfer, sandboxRootLocus } from '../src/engine/sandboxTransfer'
import { polyEval, cabs } from '../src/engine/complex'

describe('sandbox matrices', () => {
  it.each([
    { a: [[2, 1], [1, 2]], p: 2, q: 0, type: '正定' },
    { a: [[1, 1], [1, 1]], p: 1, q: 0, type: '半正定' },
    { a: [[-2, 1], [1, -2]], p: 0, q: 2, type: '负定' },
    { a: [[-1, 1], [1, -1]], p: 0, q: 1, type: '半负定' },
    { a: [[0, -2, 0], [-2, 0, 1], [0, 1, 0]], p: 1, q: 1, type: '不定' },
    { a: [[0, 0], [0, 0]], p: 0, q: 0, type: '零型（半正定且半负定）' },
  ])('classifies the inertia of $type forms', ({ a, p, q, type }) => {
    const result = analyzeSandboxMatrix(a)
    expect(result.inertia).toEqual({ p, q, zero: a.length - p - q })
    expect(result.definiteness).toBe(type)
  })

  it('preserves exact row rank, determinants and symmetry past the Number precision boundary', () => {
    const a = [['9007199254740993', '9007199254740992'], ['9007199254740992', '9007199254740991']]
    const result = analyzeSandboxMatrix(a)
    expect(result.exactDeterminant).toBe(-1n)
    expect(result.rank).toBe(2)
    expect(result.inertia).toEqual({ p: 1, q: 1, zero: 0 })
    expect(result.characteristicPolynomial.at(-1)).toBe(-1)
    expect(result.rref.map(row => row.map(x => x || 0))).toEqual([[1, 0], [0, 1]])
    expect(analyzeSandboxMatrix([['1', '9007199254740992'], ['9007199254740993', '0']]).inertia).toBeNull()
    expect(analyzeSandboxMatrix([['9007199254740993', '0'], ['0', '-9007199254740992']]).trace).toBe(1)
  })

  it('uses LU for symbolic nonintegral cells and keeps the small independent rows', () => {
    const result = analyzeSandboxMatrix([['sqrt(2)', '1/2'], ['1/2', 'sqrt(2)']])
    expect(result.exactDeterminant).toBeNull()
    expect(result.determinant).toBeCloseTo(1.75, 12)
    expect(result.inverse![0][1]).toBeCloseTo(-0.5 / 1.75, 12)
    expect(result.eigenvalues.map(z => z.re)).toEqual([
      expect.closeTo(Math.SQRT2 + 0.5, 12), expect.closeTo(Math.SQRT2 - 0.5, 12),
    ])
    const scaled = analyzeSandboxMatrix([[1e25, 0], [0, 0.5]])
    expect(scaled.rank).toBe(2)
    expect(scaled.definiteness).toBe('正定')
  })

  it('expands a sixth-order characteristic polynomial and resolves three complex conjugate pairs', () => {
    const n = 6
    const a = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) =>
      i % 2 === 0 && j === i + 1 ? -(i / 2 + 1) : i % 2 && i === j + 1 ? (i + 1) / 2 : 0))
    const result = analyzeSandboxMatrix(a)
    expect(result.exactDeterminant).toBe(36n)
    expect(result.characteristicPolynomial).toEqual([1, 0, 14, 0, 49, 0, 36])
    expect(result.eigenvalues.map(z => Math.round(z.im)).sort((a, b) => a - b)).toEqual([-3, -2, -1, 1, 2, 3])
    for (const z of result.eigenvalues) expect(cabs(polyEval(result.characteristicPolynomial, z))).toBeLessThan(1e-9)
  })
})

describe('custom continuous-time systems', () => {
  it('distinguishes a defective integrator from a semisimple imaginary-axis pair', () => {
    const s = { A: [[0, 1], [0, 0]], B: [0, 1], C: [1, 0], D: 0 }
    const data = analyzeSandboxStateSpace(s)
    expect(data.stability).toBe('不稳定')
    expect(data.controlRank).toBe(2)
    expect(data.observeRank).toBe(2)
    expect(data.phase?.trajectories.length).toBeGreaterThan(0)
    const end = data.step.at(-1)!
    expect(end.y).toBeCloseTo(end.x ** 2 / 2, 9)
    expect(analyzeSandboxStateSpace({ ...s, A: [[0, 1], [-1, 0]] }).stability).toBe('临界稳定')
    expect(analyzeSandboxStateSpace({ ...s, A: [[1e-14, 0], [0, -1]] }).stability).toBe('不稳定')
  })

  it('projects the complete 3D dynamics and keeps the feedthrough term in its step response', () => {
    const data = analyzeSandboxStateSpace({ A: [[-1, 0, 2], [0, -2, 0], [0, 0, -3]], B: [0, 0, 1], C: [1, 0, 0], D: 0.5 })
    expect(data.controlRank).toBe(2)
    expect(data.observeRank).toBe(2)
    expect(data.stability).toBe('渐近稳定')
    expect(data.projections[3][0].x).toBe(0)
    expect(data.projections[3][20].x).toBeGreaterThan(0)
    expect(data.step[0].y).toBe(0.5)
    const last = data.step.at(-1)!
    expect(last.y).toBeCloseTo(0.5 + (1 - Math.exp(-last.x)) - (1 - Math.exp(-3 * last.x)) / 3, 9)
  })

  it('analyzes the natural cubic transfer from the Pro preset and maps feedback roots', () => {
    const result = analyzeSandboxTransfer(parseTransferText('10*(s+2)/(s*(s+1)*(s+5))'))
    expect(result.poles).toHaveLength(3)
    expect(result.margins.phaseMarginDeg).toBeGreaterThan(0)
    const locus = sandboxRootLocus(result.tf)
    expect(locus.kind === 'branches' && locus.locus.branches.length).toBe(3)
  })

  it('uses the original delay for responses and an explicit first-order Padé model for its locus', () => {
    const result = analyzeSandboxTransfer({ num: [1], den: [1, 1], delay: 0.5 })
    expect(result.step.segments[0].at(-1)).toEqual({ x: 0.5, y: 0 })
    expect(sandboxRootLocus(result.tf).tf).toEqual({ num: [-0.25, 1], den: [0.25, 1.25, 1] })
    const equalDegree = sandboxRootLocus({ num: [-1, 1], den: [1, 1] })
    expect(equalDegree.kind === 'points' && equalDegree.points.every(p => Number.isFinite(p.x + p.y))).toBe(true)
  })
})
