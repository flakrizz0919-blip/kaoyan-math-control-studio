import { canonicalVariable, parseSyntax, type MathNode } from './mathSyntax'

const precedence: Record<string, number> = { '+': 2, '-': 2, '*': 3, '/': 3, '^': 5 }
const mathSigns: Record<string, string> = {
  '*': '\\,', '<=': '\\le ', '>=': '\\ge ', '!=': '\\ne ', '==': '=',
}
const texNames: Record<string, string> = {
  asin: 'arcsin', acos: 'arccos', atan: 'arctan', acot: 'arccot',
  sign: 'sgn', arsinh: 'arsinh', asinh: 'arsinh', acosh: 'arcosh', atanh: 'artanh',
}
const parens = (tex: string) => '\\left(' + tex + '\\right)'

function render(node: MathNode, parent = 0): string {
  switch (node.kind) {
    case 'number': {
      if (node.text === 'pi') return '\\pi '
      const [base, power] = node.text.split('e')
      return node.text !== 'e' && power ? base + '\\times 10^{' + power + '}' : node.text
    }
    case 'variable': return node.name === 'theta' ? '\\theta ' : node.name === 'yp' ? "y'" : node.name.replaceAll('_', '\\_')
    case 'negative': {
      const text = '-' + render(node.arg, 4)
      return parent > 4 ? parens(text) : text
    }
    case 'binary': {
      if (node.op === '/') return '\\frac{' + render(node.left) + '}{' + render(node.right) + '}'
      const level = precedence[node.op] ?? 1
      const op = mathSigns[node.op] ?? node.op
      let text: string
      if (node.op === '^') text = '{' + render(node.left, level + 1) + '}^{' + render(node.right) + '}'
      else text = render(node.left, level) + op + render(node.right, node.op === '-' ? level + 1 : level)
      return parent > level ? parens(text) : text
    }
    case 'call': {
      const args = node.args.map(arg => render(arg))
      if (node.name === 'piecewise') return '\\begin{cases}' + args[1] + ' & ' + args[0] + '\\\\' + args[2] + ' & \\text{其他}\\end{cases}'
      if (node.name === 'sqrt' || node.name === 'cbrt') return '\\sqrt' + (node.name === 'cbrt' ? '[3]' : '') + '{' + args[0] + '}'
      if (node.name === 'abs') return '\\left|' + args[0] + '\\right|'
      return '\\operatorname{' + (texNames[node.name] ?? node.name) + '}' + parens(args.join(','))
    }
  }
}

/** Format the validated grammar so mathematical preview and plotted semantics agree. */
export function mathExpressionToTex(input: string, variables: readonly string[] = ['x']): string {
  return render(parseSyntax(input, variables.map(canonicalVariable)))
}
