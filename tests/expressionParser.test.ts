import { expect, it } from 'vitest'
import {
  integrate, mathExpressionToTex, parseConstant, parseExpression, parseExpression2D, parseExpression3D,
  parseImplicitExpression, parseMathExpression, parseTransferText, sampleCartesian,
} from '../src/engine'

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

it.each([
  ['|x-1| + |x+1|', -3, 6],
  ['||x|-1|+|sin(x)|', -Math.PI, Math.PI-1],
  ['2|x||x+1|', -2, 4],
  ['sin^2(x) + cos²（x）', 0.9, 1],
  ['ln^2(x)+√x+√(x+5)', 4, Math.log(4) ** 2 + 5],
  ['\\frac{1}{1+x^2}', 2, 0.2],
  ['\\frac{\\frac{1}{2}}{\\sqrt{x}}', 4, 0.25],
  ['\\left|\\sin{x}\\right| \\cdot \\pi', -Math.PI / 2, Math.PI],
  ['\\cos^{2}{x} + \\sin^2(x)', 1.2, 1],
  ['(arcsin(x)+\\arccos(x))/\\arctan(1)', 0.3, 2],
  ['sinx + cosx + tanx + lnx', 1, Math.sin(1) + Math.cos(1) + Math.tan(1)],
  ['sinx² + √x²', -2, Math.sin(4) + 2],
  ['x^(1/3)', -8, -2], ['x^(2/3)', -8, 4], ['x^(1/5)', -32, -2], ['x^(-1/3)', -8, -0.5],
  ['piecewise(x<=0,-x,sqrt(x))', -9, 9],
  ['x<0 ? -x : x^2', 2, 4],
  ['x < 0 ? -x : x == 0 ? 10 : x', 0, 10],
  ['max(x,min(0,-x))+step(x)+u(-x)', 1, 2],
  ['x³ – 2x⁴ + 2·x', 2, -20],
] as const)('evaluates shorthand %s', (source, x, expected) => {
  expect(parseExpression(source)(x)).toBeCloseTo(expected, 12)
})

it.each([
  ['arccot', Math.atan2(1, 0.5)], ['acot', Math.atan2(1, 0.5)], ['arsinh', Math.asinh(0.5)],
  ['asinh', Math.asinh(0.5)], ['artanh', Math.atanh(0.5)], ['atanh', Math.atanh(0.5)],
  ['sgn', 1], ['lg', Math.log10(0.5)], ['round', 1], ['ceil', 1], ['frac', 0.5],
] as const)('evaluates the alias %s', (name, expected) => {
  expect(parseExpression(name + '(x)')(0.5)).toBeCloseTo(expected, 12)
})

it('evaluates named variables, compact products and derivative symbols only in their declared scope', () => {
  expect(parseExpression2D('xy + x y + exp(x)y')(0, 3)).toBe(3)
  expect(parseExpression3D("y′+y'+yp+z+xy")(2, 3, 4)).toBe(22)
  expect(parseMathExpression('r cos(θ) + r\\sin(\\theta)', ['r', 'theta'])({ r: 2, theta: Math.PI / 2 })).toBeCloseTo(2)
  expect(parseMathExpression('theta*t', ['t', 'θ'])({ t: 3, θ: 2 })).toBe(6)
  expect(() => parseExpression2D("y'")).toThrow()
  expect(() => parseExpression('xy')).toThrow()
})

it('supports symbolic constants, domain errors and nested comparisons', () => {
  expect(parseConstant('2*pi')).toBe(2*Math.PI)
  expect(parseConstant('-π/2+sqrt(2)+ln(e)')).toBeCloseTo(-Math.PI / 2 + Math.SQRT2 + 1)
  expect(parseConstant('arcosh(3) - acosh(3) + frac(-1.2)')).toBeCloseTo(0.8)
  expect(parseConstant('step(0)')).toBe(1)
  expect(parseConstant('1!=2 ? (2>=1 ? 3 : 4) : 0')).toBe(3)
  expect(parseExpression('x^0.5')(-1)).toBeNaN()
  expect(parseExpression('x^pi')(-1)).toBeNaN()
  expect(() => parseConstant('1/0')).toThrow()
  expect(() => parseConstant('x')).toThrow()
})

it('reads a single top-level implicit equation or a level-set expression', () => {
  expect(parseImplicitExpression('x^2 + y^2 = 1')(0, 0)).toBe(-1)
  expect(parseImplicitExpression('x^2+y^2-1')(0, 1)).toBe(0)
  expect(parseImplicitExpression('piecewise(x==0,y,x)=2')(0, 3)).toBe(1)
  for (const text of ['x=y=0', '(x=y)', '=x', 'y=']) expect(() => parseImplicitExpression(text)).toThrow()
})

it('validates expressions before creating a TeX preview', () => {
  expect(mathExpressionToTex('sqrt(x)/pi')).toContain('\\frac{\\sqrt{x}}{\\pi')
  expect(mathExpressionToTex('|x|')).toBe('\\left|x\\right|')
  expect(mathExpressionToTex('x<0 ? -x : x^2')).toContain('\\begin{cases}')
  expect(() => mathExpressionToTex('\\htmlClass{abc}{x}')).toThrow()
})

it.each(['('.repeat(50)+'x'+')'.repeat(50), 'min(x)', 'max(1,)', 'piecewise(x,1)', 'x ? 2', '\\frac{x}', '|x',
  'Math.sin(x)', 'constructor(x)', 'x[0]', 'y = 2', '[]', '\\unknown{x}', 'x'.repeat(513)])(
  'bounds and rejects invalid math syntax %s', input => expect(() => parseExpression(input)).toThrow(),
)

it('expands factored transfer functions and polynomial fields in descending order', () => {
  expect(parseTransferText('10*(s+2)/(s*(s+1)*(s+5))')).toEqual({ num: [10, 20], den: [1, 6, 5, 0] })
  expect(parseTransferText('G(s) = 4/(s^2 + 1.2*s + 4)')).toEqual({ num: [4], den: [1, 1.2, 4] })
  expect(parseTransferText('s + 2', 's*(s+1)*(s^2+2*s+5)')).toEqual({ num: [1, 2], den: [1, 3, 7, 5, 0] })
  expect(parseTransferText('0, 1, -2', '1 3 2')).toEqual({ num: [1, -2], den: [1, 3, 2] })
  expect(parseTransferText('1, 3, 2')).toEqual({ num: [1, 3, 2], den: [1] })
  expect(parseTransferText('(s+1)^3')).toEqual({ num: [1, 3, 3, 1], den: [1] })
  expect(parseTransferText('s^-1+1')).toEqual({ num: [1, 1], den: [1, 0] })
  expect(parseTransferText('2s（s+1）')).toEqual({ num: [2, 2, 0], den: [1] })
})

it.each(['(s+1)^9', 's^8*s', 's^0.5', '1/(s-s)', '1,,3', 'sin(s)', '4/(s+)', 'x+1',
  '1e300*1e300*s', '0,1,2,3,4,5,6,7,8,9'])('rejects an unsafe or unsupported transfer function %s', text => {
  expect(() => parseTransferText(text)).toThrow()
})
