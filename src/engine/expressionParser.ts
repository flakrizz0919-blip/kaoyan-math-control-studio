type Expression = (x: number) => number

const functions: Record<string, (value: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  cot: x => 1 / Math.tan(x), sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, cbrt: Math.cbrt,
  abs: Math.abs, sign: Math.sign, floor: Math.floor,
}
const names = new RegExp('^(?:' + [...Object.keys(functions), 'pi', 'e', 'x']
  .sort((a, b) => b.length - a.length).join('|') + ')')
const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/

/** A bounded expression grammar with conventional unary signs and right-associative powers. */
export function parseExpression(input: string): Expression {
  if (input.length > 512) throw new RangeError('表达式最长为 512 个字符')
  const source = input.toLowerCase().replaceAll('π', 'pi').replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/')
  let offset = 0

  function fail(message: string): never {
    throw new SyntaxError(message + '（位置 ' + (offset + 1) + '）')
  }
  function peek() {
    while (offset < source.length && /\s/.test(source[offset])) offset++
    return source[offset] ?? ''
  }
  function consume(token: string) {
    if (peek() !== token) return false
    offset++
    return true
  }
  function group(): Expression {
    const expr = sum()
    if (!consume(')')) fail('缺少右括号')
    return expr
  }
  function atom(): Expression {
    const start = peek()
    if (consume('(')) return group()
    const literal = number.exec(source.slice(offset))?.[0]
    if (literal) {
      const value = Number(literal)
      if (!Number.isFinite(value)) fail('数值过大')
      offset += literal.length
      return () => value
    }
    const name = names.exec(source.slice(offset))?.[0]
    if (!name) return fail(start ? '无法识别的符号' : '缺少数值或函数')
    offset += name.length
    if (name === 'x') return x => x
    if (name === 'pi') return () => Math.PI
    if (name === 'e') return () => Math.E
    if (!consume('(')) fail('函数需要括号')
    const argument = group()
    return x => functions[name](argument(x))
  }
  function unary(): Expression {
    if (consume('+')) return unary()
    if (consume('-')) {
      const right = unary()
      return x => -right(x)
    }
    const base = atom()
    if (!consume('^')) return base
    const exponent = unary()
    return x => base(x) ** exponent(x)
  }
  function product(): Expression {
    let expr = unary()
    for (let next = peek(); next && /[*/(a-z]/.test(next); next = peek()) {
      if (next === '*' || next === '/') offset++
      const left = expr
      const right = unary()
      expr = next === '/' ? x => left(x) / right(x) : x => left(x) * right(x)
    }
    return expr
  }
  function sum(): Expression {
    let expr = product()
    for (let next = peek(); next === '+' || next === '-'; next = peek()) {
      offset++
      const left = expr
      const right = product()
      expr = next === '+' ? x => left(x) + right(x) : x => left(x) - right(x)
    }
    return expr
  }

  const expression = sum()
  if (peek()) fail('多余的符号')
  return expression
}
