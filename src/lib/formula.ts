/**
 * Parser & evaluator rumus blok kalkulator (konten edukasi fase 4,
 * plan/bookpedia/educational-content-plan.md §7.1). Ditulis sendiri — TANPA
 * `eval`/`new Function` dan tanpa paket tambahan — supaya rumus dari penulis
 * tidak bisa menjalankan kode apa pun.
 *
 * Didukung: angka (titik desimal), nama variabel `[a-zA-Z_][a-zA-Z0-9_]*`,
 * operator + - * / % ^, kurung, minus unary, fungsi
 * min, max, round(x[, digit]), abs, ceil, floor, sqrt.
 *
 * SALINAN dari bookpedia-api `src/common/interactive-block/formula.ts` — ubah keduanya.
 */

type Token =
  | { kind: 'number'; value: number }
  | { kind: 'name'; value: string }
  | { kind: 'op'; value: string }
  | { kind: 'paren'; value: '(' | ')' }
  | { kind: 'comma' };

type Node =
  | { kind: 'number'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; operand: Node }
  | { kind: 'binary'; op: string; left: Node; right: Node }
  | { kind: 'call'; name: string; args: Node[] };

export class FormulaError extends Error {}

const hasOwn = (target: object, key: string): boolean => Object.prototype.hasOwnProperty.call(target, key);

const FUNCTIONS: Record<string, { min: number; max: number; fn: (...args: number[]) => number }> = {
  min: { min: 1, max: 20, fn: (...args) => Math.min(...args) },
  max: { min: 1, max: 20, fn: (...args) => Math.max(...args) },
  round: {
    min: 1,
    max: 2,
    fn: (value, digits = 0) => {
      const factor = 10 ** Math.max(0, Math.min(10, Math.trunc(digits)));
      return Math.round(value * factor) / factor;
    },
  },
  abs: { min: 1, max: 1, fn: Math.abs },
  ceil: { min: 1, max: 1, fn: Math.ceil },
  floor: { min: 1, max: 1, fn: Math.floor },
  sqrt: { min: 1, max: 1, fn: Math.sqrt },
};

const PRECEDENCE: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3 };
const MAX_FORMULA_LENGTH = 500;
const MAX_NODES = 300;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i];
    if (/\s/.test(char)) {
      i += 1;
    } else if (/[0-9.]/.test(char)) {
      const match = /^(?:\d+\.?\d*|\.\d+)/.exec(source.slice(i));
      if (!match) throw new FormulaError(`Angka tidak valid di posisi ${i + 1}.`);
      tokens.push({ kind: 'number', value: Number(match[0]) });
      i += match[0].length;
    } else if (/[a-zA-Z_]/.test(char)) {
      const match = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(source.slice(i));
      if (!match) throw new FormulaError(`Nama tidak valid di posisi ${i + 1}.`);
      tokens.push({ kind: 'name', value: match[0] });
      i += match[0].length;
    } else if ('+-*/%^'.includes(char)) {
      tokens.push({ kind: 'op', value: char });
      i += 1;
    } else if (char === '(' || char === ')') {
      tokens.push({ kind: 'paren', value: char });
      i += 1;
    } else if (char === ',') {
      tokens.push({ kind: 'comma' });
      i += 1;
    } else {
      throw new FormulaError(`Karakter "${char}" tidak diizinkan dalam rumus.`);
    }
  }
  return tokens;
}

/** Recursive-descent parser → AST. */
function parse(tokens: Token[]): Node {
  let position = 0;
  let nodes = 0;
  const count = <T extends Node>(node: T): T => {
    nodes += 1;
    if (nodes > MAX_NODES) throw new FormulaError('Rumus terlalu panjang.');
    return node;
  };
  const peek = () => tokens[position];

  function parseExpression(minPrecedence: number): Node {
    let left = parseUnary();
    for (;;) {
      const token = peek();
      if (!token || token.kind !== 'op') break;
      const precedence = PRECEDENCE[token.value];
      if (precedence < minPrecedence) break;
      position += 1;
      // ^ asosiatif kanan, lainnya kiri.
      const right = parseExpression(token.value === '^' ? precedence : precedence + 1);
      left = count({ kind: 'binary', op: token.value, left, right });
    }
    return left;
  }

  function parseUnary(): Node {
    const token = peek();
    if (token?.kind === 'op' && (token.value === '-' || token.value === '+')) {
      position += 1;
      // Minus unary lebih lemah dari pangkat: -2^2 = -(2^2) = -4.
      const operand = parseExpression(PRECEDENCE['^']);
      return token.value === '-' ? count({ kind: 'unary', operand }) : operand;
    }
    return parsePrimary();
  }

  function parsePrimary(): Node {
    const token = peek();
    if (!token) throw new FormulaError('Rumus berakhir terlalu cepat.');
    position += 1;
    if (token.kind === 'number') return count({ kind: 'number', value: token.value });
    if (token.kind === 'paren' && token.value === '(') {
      const inner = parseExpression(1);
      const close = peek();
      if (close?.kind !== 'paren' || close.value !== ')') throw new FormulaError('Kurung tutup ")" kurang.');
      position += 1;
      return inner;
    }
    if (token.kind === 'name') {
      const next = peek();
      if (next?.kind === 'paren' && next.value === '(') {
        const spec = hasOwn(FUNCTIONS, token.value) ? FUNCTIONS[token.value] : undefined;
        if (!spec) throw new FormulaError(`Fungsi "${token.value}" tidak dikenal.`);
        position += 1;
        const args: Node[] = [];
        if (!(peek()?.kind === 'paren' && (peek() as { value: string }).value === ')')) {
          for (;;) {
            args.push(parseExpression(1));
            if (peek()?.kind === 'comma') {
              position += 1;
              continue;
            }
            break;
          }
        }
        const close = peek();
        if (close?.kind !== 'paren' || close.value !== ')') throw new FormulaError(`Kurung tutup fungsi "${token.value}" kurang.`);
        position += 1;
        if (args.length < spec.min || args.length > spec.max) {
          throw new FormulaError(`Fungsi "${token.value}" butuh ${spec.min === spec.max ? spec.min : `${spec.min}–${spec.max}`} argumen.`);
        }
        return count({ kind: 'call', name: token.value, args });
      }
      return count({ kind: 'var', name: token.value });
    }
    throw new FormulaError('Susunan rumus tidak valid.');
  }

  const tree = parseExpression(1);
  if (position < tokens.length) throw new FormulaError('Ada bagian rumus yang tidak terbaca.');
  return tree;
}

function collectVariables(node: Node, into: Set<string>): Set<string> {
  switch (node.kind) {
    case 'var':
      into.add(node.name);
      break;
    case 'unary':
      collectVariables(node.operand, into);
      break;
    case 'binary':
      collectVariables(node.left, into);
      collectVariables(node.right, into);
      break;
    case 'call':
      node.args.forEach((arg) => collectVariables(arg, into));
      break;
  }
  return into;
}

function evaluateNode(node: Node, variables: Record<string, number>): number {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'var':
      // hasOwn: nama seperti `constructor` tidak boleh membaca properti prototype.
      return hasOwn(variables, node.name) ? Number(variables[node.name]) : Number.NaN;
    case 'unary':
      return -evaluateNode(node.operand, variables);
    case 'binary': {
      const left = evaluateNode(node.left, variables);
      const right = evaluateNode(node.right, variables);
      switch (node.op) {
        case '+':
          return left + right;
        case '-':
          return left - right;
        case '*':
          return left * right;
        case '/':
          return left / right;
        case '%':
          return left % right;
        default:
          return left ** right;
      }
    }
    case 'call':
      return FUNCTIONS[node.name].fn(...node.args.map((arg) => evaluateNode(arg, variables)));
  }
}

export function compileFormula(source: string): { variables: Set<string>; evaluate: (values: Record<string, number>) => number } {
  if (!source.trim()) throw new FormulaError('Rumus wajib diisi.');
  if (source.length > MAX_FORMULA_LENGTH) throw new FormulaError(`Rumus maksimal ${MAX_FORMULA_LENGTH} karakter.`);
  const tree = parse(tokenize(source));
  return { variables: collectVariables(tree, new Set()), evaluate: (values) => evaluateNode(tree, values) };
}
