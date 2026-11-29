import { canonicalVariable, parseSyntax, unaryFunctions, type MathNode } from './mathSyntax'

export { parseTransferText } from './transferParser'
export { mathExpressionToTex } from './expressionTex'

// Recover small odd-denominator rationals only when they round to exactly the supplied
// exponent. Irrational exponents and even roots retain JavaScript's real-domain NaN.
function realPower(base: number, exponent: number) {
  if (!(base < 0) || Number.isInteger(exponent) || !Number.isFinite(exponent)) return base ** exponent
  const target = Math.abs(exponent)
  let remainder = target
  let prevP = 0, p = 1, prevQ = 1, q = 0
  for (let i = 0; i < 24; i++) {
    const whole = Math.floor(remainder)
    const numerator = whole * p + prevP, denominator = whole * q + prevQ
    if (denominator > 10001 || !Number.isSafeInteger(numerator)) break
    if (numerator / denominator === target) {
      if (denominator % 2 === 0) break
      return (numerator % 2 ? -1 : 1) * ((-base) ** exponent)
    }
    if (whole === remainder) break
    remainder = 1 / (remainder - whole)
    prevP = p; p = numerator
    prevQ = q; q = denominator
  }
  return NaN
}

const operations: Record<string, (a: number, b: number) => number> = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b,
  '/': (a, b) => a / b, '^': realPower,
  '<': (a, b) => Number(a < b), '<=': (a, b) => Number(a <= b),
  '>': (a, b) => Number(a > b), '>=': (a, b) => Number(a >= b),
  '==': (a, b) => Number(a === b), '!=': (a, b) => Number(a !== b),
}

type Reader<T> = (env: T) => number

function compile<T>(node: MathNode, variable: (name: string) => Reader<T>): Reader<T> {
  switch (node.kind) {
    case 'number': return () => node.value
    case 'variable': return variable(node.name)
    case 'negative': {
      const arg = compile(node.arg, variable)
      return env => -arg(env)
    }
    case 'binary': {
      const left = compile(node.left, variable), right = compile(node.right, variable)
      const op = operations[node.op]
      return env => op(left(env), right(env))
    }
    case 'call': {
      const [arg, second, third] = node.args.map(n => compile(n, variable))
      if (node.name === 'piecewise') return env => arg(env) ? second(env) : third(env)
      if (node.name === 'min') return env => Math.min(arg(env), second(env))
      if (node.name === 'max') return env => Math.max(arg(env), second(env))
      const fn = unaryFunctions[node.name]
      return env => fn(arg(env))
    }
  }
}

export function parseMathExpression(input: string, variables: readonly string[]): Reader<Record<string, number>> {
  const names = variables.map(canonicalVariable)
  return compile(parseSyntax(input, names), name => {
    const key = variables[names.indexOf(name)]
    return env => env[key]
  })
}

/** Hot sampling paths avoid constructing a variable dictionary at each point. */
export function parseExpression(input: string): (x: number) => number {
  return compile<number>(parseSyntax(input, ['x']), () => x => x)
}

function compile2D(tree: MathNode): (x: number, y: number) => number {
  const read = compile<readonly number[]>(tree, name => name === 'x' ? v => v[0] : v => v[1])
  const values = [0, 0]
  return (x, y) => {
    values[0] = x; values[1] = y
    return read(values)
  }
}

export function parseExpression2D(input: string) {
  return compile2D(parseSyntax(input, ['x', 'y']))
}

export function parseExpression3D(input: string): (x: number, y: number, z: number) => number {
  const variables = ['x', 'y', 'z', 'yp']
  const read = compile<readonly number[]>(parseSyntax(input, variables), name => {
    const index = name === 'yp' ? 2 : variables.indexOf(name)
    return v => v[index]
  })
  const values = [0, 0, 0]
  return (x, y, z) => {
    values[0] = x; values[1] = y; values[2] = z
    return read(values)
  }
}

export function parseConstant(input: string): number {
  const value = parseMathExpression(input, [])({})
  if (!Number.isFinite(value)) throw new RangeError('请输入有限的实数常量')
  return value
}

export function parseImplicitExpression(input: string) {
  return compile2D(parseSyntax(input, ['x', 'y'], true))
}
