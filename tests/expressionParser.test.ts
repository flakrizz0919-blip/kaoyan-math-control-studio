import { expect, it } from 'vitest'
import { integrate, parseExpression, sampleCartesian } from '../src/engine'

it.each([
  ['2x + (x+1)(x-1)', 3, 14],
  ['x sin(x)', Math.PI / 2, Math.PI / 2],
  ['2^3^2 - -x^2 + 2^-3', 3, 521.125],
  ['(+x^2 + 2) / (1 + x)', 2, 2],
  ['2pi + 3e + 1e-3 + .5', 0, 2 * Math.PI + 3 * Math.E + 0.501],
  ['2π − 3 × 2 ÷ 4', 0, 2 * Math.PI - 1.5],
])('parses %s with precedence and implicit products', (source, x, expected) => {
  expect(parseExpression(source)(x)).toBeCloseTo(expected, 12)
})

it.each([
  ['sin', Math.sin(0.5)], ['cos', Math.cos(0.5)], ['tan', Math.tan(0.5)],
  ['cot', 1 / Math.tan(0.5)], ['sec', 1 / Math.cos(0.5)], ['csc', 1 / Math.sin(0.5)],
  ['asin', Math.asin(0.5)], ['acos', Math.acos(0.5)], ['atan', Math.atan(0.5)],
  ['sinh', Math.sinh(0.5)], ['cosh', Math.cosh(0.5)], ['tanh', Math.tanh(0.5)],
  ['exp', Math.exp(0.5)], ['ln', Math.log(0.5)], ['log', Math.log10(0.5)],
  ['sqrt', Math.sqrt(0.5)], ['cbrt', Math.cbrt(0.5)], ['abs', 0.5], ['sign', 1], ['floor', 0],
])('evaluates %s', (name, expected) => {
  expect(parseExpression(name + '(x)')(0.5)).toBeCloseTo(expected, 12)
})

it.each(['', '2 3', 'sin x', 'sin(x,x)', 'x^', '(x+1', 'x)', 'x.constructor', 'alert(1)', 'x;1', '1e999', '('.repeat(513)])(
  'rejects the malformed or unsupported expression %s', source => {
    expect(() => parseExpression(source)).toThrow()
  },
)

it('composes with segmented Cartesian sampling and Simpson integration', () => {
  const curve = parseExpression('1/(x-.3)')
  expect(sampleCartesian(curve, [-1, 1], 122)).toHaveLength(2)
  expect(parseExpression('sqrt(x)')(-1)).toBeNaN()
  expect(integrate(parseExpression('sin(x)'), 0, Math.PI, 256)).toBeCloseTo(2, 8)
  expect(integrate(parseExpression('x^3'), 2, 0)).toBeCloseTo(-4, 10)
})
