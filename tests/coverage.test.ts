import { expect, it } from 'vitest'
import { catalog } from '../src/data'
import type { SubjectId } from '../src/types'

/** Independent topic checklist. Deleting a variant from a grouped lesson must fail this suite. */
const requiredModels: Record<SubjectId, string> = {
  'math2-calculus': [
    'power rationalPower exp naturalExp log naturalLog sin cos tan cot sec csc asin acos atan acot sinh cosh tanh asinh acosh atanh',
    'abs sign floor fraction gaussian oscillation dirichlet thomae gaussianIntegral sincIntegral',
    'cycloid astroid cardioid lemniscate rose archimedes logSpiral catenary folium tractrix conic',
    'taylorSin taylorCos taylorExp taylorLog taylorAtan taylorTan taylorPower limitSinc limitEuler limitLog limitCos',
    'odeLinear odeSeparable odeSecond odeEuler integralZero integralInfinity paraboloid saddle cone',
    'ellipsoid oneSheet twoSheets cylinder limitXY limitParabolic lagrange',
  ].join(' '),
  'math2-linalg': [
    'transform2 transform3 upper lower anti vandermonde arrowhead tridiagonal equalSum circulant blockUpper',
    'blockAnti rankOne identities gramSchmidt cofactor constantTriangle eigen similar orthogonal quadratic affine homogeneous',
  ].join(' '),
  'auto-control': [
    'signals gain integrator differentiator lag1 lead1 oscillator lead2 delay allpass firstOrder secondOrder',
    'addedZero addedRhpZero addedPole twoPoles threePoles twoOne threeOne positive margins nyquist',
    'lead lag leadLag pid routh steadyError saturation deadZone relay hysteresis backlash',
  ].join(' '),
  'linear-control': [
    'phase transition controllability observability pbh poles damping observer lyapunov',
    'companion observable modal jordan',
  ].join(' '),
}

for (const [subject, required] of Object.entries(requiredModels)) {
  it(subject + ' includes all required computational models', () => {
    const present = catalog
      .filter((item) => item.subject === subject)
      .flatMap((item) => item.config.variants.map((v) => v.model))
    expect(present).toEqual(expect.arrayContaining(required.split(' ')))
  })
}

it('keeps the real, conjugate and repeated modes addressable in modern control', () => {
  const ids = catalog.filter((item) => item.subject === 'linear-control').map((item) => item.id)
  expect(ids).toEqual(
    expect.arrayContaining([
      'phase-general',
      'phase-focus',
      'phase-jordan',
      'transition-real',
      'transition-complex',
      'transition-jordan',
    ]),
  )
})
