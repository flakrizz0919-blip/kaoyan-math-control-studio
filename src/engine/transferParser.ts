import { polyAdd, polyMul, polyTrim } from './complex'
import { parseSyntax, type MathNode } from './mathSyntax'

type Rational = { num: number[]; den: number[] }
const polynomial = (num: number[]): Rational => ({ num, den: [1] })
const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

function checked(num: number[], den: number[]): Rational {
  if (Math.max(num.length, den.length) > 9) throw new RangeError('传递函数最高支持 8 次多项式')
  if (![...num, ...den].every(Number.isFinite)) throw new RangeError('多项式系数超出有限范围')
  if (!den.some(v => v !== 0)) throw new RangeError('分母多项式不能为零')
  return { num, den }
}

function expand(node: MathNode): Rational {
  if (node.kind === 'number') return polynomial([node.value])
  if (node.kind === 'variable') return polynomial([1, 0])
  if (node.kind === 'negative') {
    const term = expand(node.arg)
    return { num: term.num.map(v => -v || 0), den: term.den }
  }
  if (node.kind !== 'binary') throw new SyntaxError('传递函数需为 s 的有理多项式')
  const a = expand(node.left), b = expand(node.right)
  switch (node.op) {
    case '*': return checked(polyMul(a.num, b.num), polyMul(a.den, b.den))
    case '/': return checked(polyMul(a.num, b.den), polyMul(a.den, b.num))
    case '+':
    case '-': return checked(
      polyAdd(polyMul(a.num, b.den), polyMul(b.num, a.den), node.op === '+' ? 1 : -1),
      polyMul(a.den, b.den),
    )
    case '^': {
      const exponent = b.num[0] / b.den[0]
      if (b.num.length !== 1 || b.den.length !== 1 || !Number.isInteger(exponent) || Math.abs(exponent) > 8)
        throw new RangeError('多项式幂需为 −8 到 8 之间的整数')
      const base = exponent < 0 ? checked(a.den, a.num) : a
      let result = polynomial([1])
      for (let i = 0; i < Math.abs(exponent); i++)
        result = checked(polyMul(result.num, base.num), polyMul(result.den, base.den))
      return result
    }
    default: throw new SyntaxError('传递函数仅支持四则运算和整数幂')
  }
}

function readTransfer(input: string): Rational {
  if (input.length > 512) throw new RangeError('表达式最长为 512 个字符')
  const text = input.trim().replace(/−|–/g, '-').replaceAll('，', ',')
  const coefficients = text.split(/\s*,\s*|\s+/)
  if (coefficients.every(value => numeric.test(value))) {
    if (coefficients.length > 9) throw new RangeError('请输入最多 9 个降幂系数')
    return checked(polyTrim(coefficients.map(Number)), [1])
  }
  return expand(parseSyntax(text.replace(/^g\s*\(\s*s\s*\)\s*=\s*/i, ''), ['s']))
}

/** With two fields each field is a descending coefficient list or a polynomial in s. */
export function parseTransferText(input: string, denominator?: string): Rational {
  const numerator = readTransfer(input)
  if (denominator === undefined) return numerator
  const divisor = readTransfer(denominator)
  if (numerator.den.length !== 1 || divisor.den.length !== 1)
    throw new SyntaxError('分子和分母请各输入一个多项式')
  return checked(numerator.num.map(v => v / numerator.den[0]), divisor.num.map(v => v / divisor.den[0]))
}
