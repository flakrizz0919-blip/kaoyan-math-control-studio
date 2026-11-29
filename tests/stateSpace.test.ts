import { expect, it } from 'vitest'
import {
  addMatrix,
  analyzeReachability,
  canonicalForm,
  characteristicPolynomial,
  classifyEquilibrium,
  complex,
  determinant,
  energy,
  identity,
  lyapunov2,
  multiply,
  normInf,
  observerGain,
  outer,
  phasePortrait,
  placePoles,
  simulateLti,
  transpose,
} from '../src/engine'
import { catalogById } from '../src/data'
import { evaluateItem } from '../src/engine'

it('agrees on Kalman and complex PBH ranks for coupled, decoupled and repeated modes', () => {
  for (const [A, B, C, rc, ro] of [
    [
      [
        [-1, 0],
        [0, -2],
      ],
      [1, 1],
      [1, 1],
      2,
      2,
    ],
    [
      [
        [-1, 0],
        [0, -2],
      ],
      [1, 0],
      [1, 1],
      1,
      2,
    ],
    [
      [
        [-1, 0],
        [0, -1],
      ],
      [1, 1],
      [1, 1],
      1,
      1,
    ],
    [
      [
        [0, -2],
        [2, 0],
      ],
      [1, 0],
      [0, 1],
      2,
      2,
    ],
    [
      [
        [0, -2],
        [2, 0],
      ],
      [0, 0],
      [0, 0],
      0,
      0,
    ],
  ] as [number[][], number[], number[], number, number][]) {
    const res = analyzeReachability({ A, B, C, D: 0 })
    expect(res.controlRank).toBe(rc)
    expect(res.observeRank).toBe(ro)
    expect(res.pbh.every((x) => x.controlRank === 2)).toBe(rc === 2)
    expect(res.pbh.every((x) => x.observeRank === 2)).toBe(ro === 2)
  }
})
it('places real and conjugate poles in 2D and 3D and rejects uncontrollable modes', () => {
  const A = [
      [0, 1],
      [-2, -3],
    ],
    b = [0, 1],
    poles = [complex(-2, 3), complex(-2, -3)]
  const K = placePoles(A, b, poles)!
  expect(characteristicPolynomial(addMatrix(A, outer(b, K), -1))).toEqual([1, 4, 13])
  const a3 = [
      [0, 1, 0],
      [0, 0, 1],
      [-1, -2, -3],
    ],
    b3 = [0, 0, 1],
    desired = [-2, -3, -4]
  const closed = addMatrix(a3, outer(b3, placePoles(a3, b3, desired)!), -1)
  expect(characteristicPolynomial(closed)).toEqual([1, 9, 26, 24])
  const L = observerGain(a3, [1, 0, 0], desired)!
  expect(characteristicPolynomial(addMatrix(a3, outer(L, [1, 0, 0]), -1))).toEqual([1, 9, 26, 24])
  expect(placePoles(identity(2), [1, 1], [-1, -2])).toBeNull()
})
it('satisfies Lyapunov residuals and the energy decay identity', () => {
  const A = [
      [-1, 3],
      [-2, -4],
    ],
    Q = [
      [3, 1],
      [1, 2],
    ],
    P = lyapunov2(A, Q)!
  const derivative = addMatrix(multiply(transpose(A), P), multiply(P, A))
  expect(normInf(addMatrix(derivative, Q))).toBeLessThan(1e-8)
  expect(P[0][0]).toBeGreaterThan(0)
  expect(determinant(P)).toBeGreaterThan(0)
  expect(energy(derivative, [1, 2])).toBeCloseTo(-energy(Q, [1, 2]), 10)
  expect(
    lyapunov2([
      [0, -1],
      [1, 0],
    ]),
  ).toBeNull()
})
it('classifies centers, defective and non-isolated equilibria; observer error decays', () => {
  expect(
    classifyEquilibrium([
      [0, -1],
      [1, 0],
    ]),
  ).toBe('center')
  expect(
    classifyEquilibrium([
      [-1, 1],
      [0, -1],
    ]),
  ).toBe('stable-defective-node')
  expect(
    classifyEquilibrium([
      [0, 0],
      [0, 1],
    ]),
  ).toBe('line-of-equilibria')
  const obs = evaluateItem(catalogById.get('luenberger')!)
  if (obs.kind !== 'observer' || !obs.estimates) throw Error()
  expect(obs.estimates[0].state).toEqual([0, 0])
  expect(Math.hypot(...obs.estimates.at(-1)!.error)).toBeLessThan(0.01)
})
it('preserves input-output behavior across companion, observable, modal and Jordan realizations', () => {
  const cancellation = canonicalForm({ num: [1, 2], den: [1, 4, 4] }, 'modal')
  expect(cancellation?.A).toEqual([
    [-2, 0],
    [0, -2],
  ])
  for (const den of [
    [1, 3, 2],
    [1, 4, 4],
  ]) {
    const tf = { num: [1, 2, 4], den }
    const target = simulateLti(canonicalForm(tf, 'companion')!, { end: 2 }).samples
    for (const kind of ['observable', 'modal', 'jordan'] as const) {
      const sys = canonicalForm(tf, kind)
      if (kind === 'modal' && den[1] === 4) {
        expect(sys).toBeNull()
        continue
      }
      const y = simulateLti(sys!, { end: 2 }).samples
      expect(Math.max(...y.map((v, i) => Math.abs(v.output - target[i].output)))).toBeLessThan(1e-8)
    }
  }
})

it('resolves stiff decay and fast rotations independently of output spacing', () => {
  const base = { B: [0, 0], C: [1, 0], D: 0 }
  const stiff = simulateLti({ ...base, A: [[-500, 0], [0, -1]] }, { initial: [1, 1], end: 1 })
  expect(stiff.samples).toHaveLength(401)
  expect(stiff.samples[1].state[0]).toBeCloseTo(Math.exp(-1.25), 5)
  expect(stiff.samples.at(-1)!.state[1]).toBeCloseTo(Math.exp(-1), 8)
  const A = [[0, 1], [-10000, 0]]
  const rotating = simulateLti({ ...base, A }, { initial: [1, 0], samples: 11, end: 0.5 })
  expect(rotating.samples.at(-1)!.output).toBeCloseTo(Math.cos(50), 4)
  const phase = phasePortrait(A, [{ x: 1, y: 0 }], 0.5)
  expect(phase.trajectories[0]).toHaveLength(401)
  expect(phase.trajectories[0].at(-1)!.y).toBeCloseTo(-100 * Math.sin(50), 6)
})
