import { expect, it } from 'vitest'
import {
  addMatrix,
  adjugate,
  arrowheadValue,
  determinant,
  determinantExact,
  determinantLab,
  eigen2,
  gramSchmidt,
  identity,
  inverse,
  matrixExp,
  multiply,
  normInf,
  quadraticForm,
  rank,
  scaleMatrix,
  solveLinearSystem,
  transpose,
  tridiagonalValue,
  vandermonde,
  vandermondeValue,
} from '../src/engine'
import type { DeterminantModel } from '../src/types'

it('separates floating LU and exact integer elimination, including row exchanges', () => {
  const k = 10n ** 30n
  expect(
    determinantExact([
      [k, k - 1n],
      [k + 1n, k],
    ]),
  ).toBe(1n)
  expect(
    determinant([
      [0, 2],
      [3, 4],
    ]),
  ).toBe(-6)
  expect(
    determinantExact([
      [0, 1, 2],
      [3, 4, 5],
      [6, 0, 1],
    ]),
  ).toBe(-21n)
  expect(() => determinantExact([[0.1]])).toThrow()
})
it('evaluates Vandermonde, arrowhead with a zero diagonal, Toeplitz and block patterns', () => {
  expect(vandermondeValue([1, 2, 4, 5])).toBe(72)
  expect(determinant(vandermonde([1, 2, 4, 5]))).toBeCloseTo(72, 10)
  expect(vandermondeValue([3, 1, 1])).toBe(0)
  expect(arrowheadValue(5, [0, 3], [2, 4], [1, 5])).toBe(-6)
  expect(tridiagonalValue(6, 2, -1, -1)).toBe(7)
  const patterns: DeterminantModel[] = [
    'upper',
    'lower',
    'anti',
    'arrowhead',
    'tridiagonal',
    'equalSum',
    'circulant',
    'blockUpper',
    'blockAnti',
    'rankOne',
    'identities',
    'gramSchmidt',
    'vandermonde',
    'constantTriangle',
    'cofactor',
  ]
  for (const pattern of patterns)
    for (const n of [1, 2, 3, 4, 5, 6])
      for (const a of [-2, 0, 2]) {
        const result = determinantLab(pattern, n, a, 1, -1)
        expect(result.numerical).toBeCloseTo(result.analytical, 5)
        if (result.exactInteger !== null)
          expect(Number(result.exactInteger)).toBeCloseTo(result.analytical, 6)
        for (const check of result.checks)
          if (check.left !== null) expect(check.left).toBeCloseTo(check.right!, 4)
      }
  expect(determinantLab('blockAnti', 6, 1).analytical).toBe(-720)
  expect(determinantLab('constantTriangle', 5, 3, 1, 1).analytical).toBe(112)
  const expansion = determinantLab('cofactor', 4, 2, -1, -1, 2)
  expect(expansion.expansion.map((e) => e.row)).toEqual([1, 1, 1, 1])
  expect(expansion.expansion.reduce((s, e) => s + e.term, 0)).toBe(5)
  const border = determinantLab('rankOne', 4)
  expect(determinant(border.auxiliaryMatrices.bordered)).toBeCloseTo(border.analytical, 10)
})
it('preserves adjugate identities for singular and nonsingular matrices', () => {
  for (const a of [
    [
      [1, 2],
      [2, 4],
    ],
    [
      [1, 2, 3],
      [0, 2, 4],
      [3, 0, 1],
    ],
  ]) {
    expect(
      normInf(addMatrix(multiply(a, adjugate(a)), scaleMatrix(identity(a.length), determinant(a)), -1)),
    ).toBeLessThan(1e-12)
  }
  expect(
    inverse([
      [1, 2],
      [2, 4],
    ]),
  ).toBeNull()
  const q = gramSchmidt([
    [1, 1],
    [1, 0],
  ])
  expect(normInf(addMatrix(multiply(transpose(q), q), identity(2), -1))).toBeLessThan(1e-12)
})
it('classifies rank geometry and returns particular solutions and a nullspace basis', () => {
  expect(
    rank([
      [1, 2, 3],
      [2, 4, 6],
    ]),
  ).toBe(1)
  expect(
    solveLinearSystem(
      [
        [1, 1],
        [1, -1],
      ],
      [3, 1],
    ).particular,
  ).toEqual([2, 1])
  const family = solveLinearSystem(
    [
      [1, 2],
      [2, 4],
    ],
    [3, 6],
  )
  expect(family.nullspace).toEqual([[-2, 1]])
  expect(family.particular).toEqual([3, 0])
  expect(
    solveLinearSystem(
      [
        [0, 0],
        [0, 0],
      ],
      [0, 1],
    ).kind,
  ).toBe('none')
})
it('finds complex eigendirections, real defects and quadratic inertia', () => {
  const e = eigen2([
    [0, -2],
    [2, 0],
  ])
  expect(e.values.map((v) => v.im).sort()).toEqual([-2, 2])
  expect(
    eigen2([
      [2, 1],
      [0, 2],
    ]).diagonalizableOverR,
  ).toBe(false)
  expect(
    eigen2([
      [2, 0],
      [0, 2],
    ]).geometricMultiplicity,
  ).toBe(2)
  for (const [vals, tag] of [
    [[2, 1, 2], 'positive'],
    [[1, 1, 1], 'semipositive'],
    [[-1, 0, -2], 'negative'],
    [[-1, 0, 0], 'seminegative'],
    [[0, 1, 0], 'indefinite'],
    [[0, 0, 0], 'zero'],
  ] as const)
    expect(quadraticForm(...([...vals] as [number, number, number])).definiteness).toBe(tag)
  const form = quadraticForm(2, 1, 2)
  expect(form.angle).toBeCloseTo(Math.PI / 4)
  expect(form.inertia).toEqual({ p: 2, q: 0, zero: 0 })
})
it('resolves 2D rotation and the quadratic term of a 3D Jordan exponential', () => {
  const r = matrixExp(
    [
      [0, -1],
      [1, 0],
    ],
    Math.PI / 2,
  )
  expect(
    normInf(
      addMatrix(
        r,
        [
          [0, -1],
          [1, 0],
        ],
        -1,
      ),
    ),
  ).toBeLessThan(1e-12)
  const j = [
    [-1, 1, 0],
    [0, -1, 1],
    [0, 0, -1],
  ]
  expect(matrixExp(j, 2)[0][2]).toBeCloseTo(2 * Math.exp(-2), 12)
  expect(normInf(addMatrix(multiply(matrixExp(j, 3), matrixExp(j, -3)), identity(3), -1))).toBeLessThan(1e-11)
})
