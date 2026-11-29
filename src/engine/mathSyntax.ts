/** Small shared grammar for real expressions and polynomial transfer functions. */
export type MathNode =
  | { kind: 'number'; value: number; text: string }
  | { kind: 'variable'; name: string }
  | { kind: 'negative'; arg: MathNode }
  | { kind: 'binary'; op: string; left: MathNode; right: MathNode }
  | { kind: 'call'; name: string; args: MathNode[] }

export const unaryFunctions: Record<string, (x: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  cot: x => 1 / Math.tan(x), sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x),
  asin: Math.asin, arcsin: Math.asin, acos: Math.acos, arccos: Math.acos, atan: Math.atan, arctan: Math.atan,
  acot: x => Math.atan2(1, x), arccot: x => Math.atan2(1, x),
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  arsinh: Math.asinh, asinh: Math.asinh, arcosh: Math.acosh, acosh: Math.acosh,
  artanh: Math.atanh, atanh: Math.atanh,
  exp: Math.exp, ln: Math.log, log: Math.log10, lg: Math.log10, sqrt: Math.sqrt, cbrt: Math.cbrt,
  abs: Math.abs, sign: Math.sign, sgn: Math.sign, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  frac: x => x - Math.floor(x), step: x => Number(x >= 0), u: x => Number(x >= 0),
}
const names = [...Object.keys(unaryFunctions), 'max', 'min', 'piecewise', 'pi', 'e']
const literal = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/
const symbols = new Map(Object.entries({
  '−': '-', '–': '-', '×': '*', '·': '*', '÷': '/', '（': '(', '）': ')', '，': ',',
  'π': 'pi', 'θ': 'theta', '√': '\\sqrt ', '²': '^2', '³': '^3', '⁴': '^4',
  '≤': '<=', '≥': '>=', '≠': '!=', '＝': '=', '＋': '+', '：': ':', '？': '?',
}))
const commands = new Map(Object.entries({
  cdot: '*', times: '*', div: '/', le: '<=', leq: '<=', ge: '>=', geq: '>=', ne: '!=', neq: '!=',
  lvert: '|', rvert: '|', vert: '|', frac: '\\frac', dfrac: '\\frac', tfrac: '\\frac',
}))

export function canonicalVariable(name: string) {
  const lower = name.toLowerCase()
  return lower === 'θ' ? 'theta' : lower
}

type Token = { text: string; at: number; end: number; number?: number; command?: boolean }

function tokenize(input: string, variables: readonly string[]): Token[] {
  if (input.length > 512) throw new RangeError('表达式最长为 512 个字符')
  if (variables.length > 32 || variables.some(name => !/^[a-z][a-z0-9_]{0,31}$/.test(name)))
    throw new RangeError('变量名格式有误')
  let source = input.toLowerCase().replace(/[−–×·÷（），πθ√²³⁴≤≥≠＝＋：？]/g, char => symbols.get(char)!)
  if (variables.includes('yp')) source = source.replace(/y['′’]/g, 'yp')
  const words = [...new Set([...names, ...variables])].sort((a, b) => b.length - a.length)
  const tokens: Token[] = []
  for (let at = 0; at < source.length;) {
    const start = at, rest = source.slice(at)
    const char = source[at]
    if (/\s/.test(char)) { at++; continue }
    const number = literal.exec(rest)?.[0]
    if (number) {
      if (!Number.isFinite(Number(number))) throw new RangeError('数值过大')
      at += number.length
      tokens.push({ text: number, number: Number(number), at: start, end: at })
      continue
    }
    if (char === '\\') {
      const match = /^\\([a-z]+|[,; !])/.exec(rest)
      if (!match) throw new SyntaxError('无法识别的 LaTeX 符号')
      at += match[0].length
      const word = match[1]
      if (word === 'left' || word === 'right' || word === 'quad' || /^[,; !]$/.test(word)) continue
      const text = commands.get(word) ?? (words.includes(word) ? word : null)
      if (!text) throw new SyntaxError('无法识别的 LaTeX 命令 ' + match[0])
      tokens.push({ text, at: start, end: at, command: true })
      continue
    }
    const operator = /^(?:<=|>=|==|!=|[+\-*/^<>=(){}|,:?])/.exec(rest)?.[0]
    const text = operator ?? words.find(word => source.startsWith(word, at))
    if (!text) throw new SyntaxError('无法识别的符号（位置 ' + (at + 1) + '）')
    at += text.length
    tokens.push({ text, at: start, end: at })
  }
  tokens.push({ text: '', at: source.length, end: source.length })
  return tokens
}

const binary = (op: string, left: MathNode, right: MathNode): MathNode => ({ kind: 'binary', op, left, right })
const call = (name: string, args: MathNode[]): MathNode => ({ kind: 'call', name, args })

/** O(input length) syntax-tree size. All recursive grammar edges use the same depth budget. */
export function parseSyntax(input: string, variables: readonly string[], allowEquation = false): MathNode {
  const tokens = tokenize(input, variables)
  let i = 0, depth = 0
  const peek = () => tokens[i].text
  const take = (text: string) => {
    if (peek() !== text) return false
    i++
    return true
  }
  function fail(message: string): never {
    throw new SyntaxError(message + '（位置 ' + (tokens[i].at + 1) + '）')
  }
  function need(text: string) {
    if (!take(text)) fail('缺少 ' + text)
  }
  function nested(read: () => MathNode) {
    if (++depth > 48) fail('表达式嵌套过深')
    const node = read()
    depth--
    return node
  }
  function group(open: string): MathNode {
    need(open)
    const expr = nested(() => conditional(false))
    need(open === '(' ? ')' : '}')
    return expr
  }
  function atom(): MathNode {
    const token = tokens[i], name = token.text
    if (name === '(' || name === '{') return group(name)
    if (take('|')) {
      const arg = nested(() => conditional(true))
      need('|')
      return call('abs', [arg])
    }
    if (token.number !== undefined) {
      i++
      return { kind: 'number', value: token.number, text: name }
    }
    if (take('\\frac')) return binary('/', group('{'), group('{'))
    if (variables.includes(name)) {
      i++
      return { kind: 'variable', name }
    }
    if (take('pi') || take('e'))
      return { kind: 'number', value: name === 'pi' ? Math.PI : Math.E, text: name }
    if (!Object.hasOwn(unaryFunctions, name) && !['min', 'max', 'piecewise'].includes(name)) fail('缺少数值或函数')
    i++
    // sin^2(x) and \sin^{2}{x} apply the power to the function value.
    let power: MathNode | undefined
    if (take('^')) {
      const sign = take('-')
      if (!sign) take('+')
      if (!['{', '('].includes(peek()) && tokens[i].number === undefined) fail('函数幂需要数值或括号')
      power = nested(atom)
      if (sign) power = { kind: 'negative', arg: power }
    }
    const args: MathNode[] = []
    const open = peek()
    if (open === '(' || open === '{') {
      i++
      do {
        args.push(nested(() => conditional(false)))
        if (args.length > 3) fail('参数过多')
      } while (take(','))
      need(open === '(' ? ')' : '}')
    } else {
      if (!token.command && tokens[i - 1].end !== tokens[i].at) fail('函数需要括号')
      args.push(nested(unary))
    }
    const arity = name === 'piecewise' ? 3 : name === 'max' || name === 'min' ? 2 : 1
    if (args.length !== arity) fail(name + ' 需要 ' + arity + ' 个参数')
    const value = call(name, args)
    return power ? binary('^', value, power) : value
  }
  function unary(): MathNode {
    if (take('+')) return nested(unary)
    if (take('-')) return { kind: 'negative', arg: nested(unary) }
    const base = atom()
    return take('^') ? binary('^', base, nested(unary)) : base
  }
  function product(stopBar: boolean): MathNode {
    let left = unary()
    for (;;) {
      const next = peek()
      if (take('*') || take('/')) left = binary(next, left, unary())
      else if (/^[a-z({\\]/.test(next) || next === '|' && !stopBar) left = binary('*', left, unary())
      else return left
    }
  }
  function sum(stopBar: boolean): MathNode {
    let left = product(stopBar)
    while (peek() === '+' || peek() === '-') left = binary(tokens[i++].text, left, product(stopBar))
    return left
  }
  function conditional(stopBar: boolean): MathNode {
    let test = sum(stopBar)
    if (['<', '<=', '>', '>=', '==', '!='].includes(peek())) test = binary(tokens[i++].text, test, sum(stopBar))
    if (!take('?')) return test
    const yes = nested(() => conditional(stopBar))
    need(':')
    return call('piecewise', [test, yes, nested(() => conditional(stopBar))])
  }
  let expr = conditional(false)
  if (allowEquation && take('=')) expr = binary('-', expr, conditional(false))
  if (peek()) fail('多余的符号')
  return expr
}
