// Deterministic calculator with French number formats. No eval, no provider:
// a bounded recursive-descent parser over + - * / ^ %, parentheses and a few
// pure functions. Accepts "1 234,56", "1.234,56", "1,234.56", "15 %", "×", "÷".
const MAX_LENGTH = 500;
const FUNCTIONS = {
  sqrt: Math.sqrt, abs: Math.abs, round: Math.round,
  floor: Math.floor, ceil: Math.ceil,
  min: (...a) => Math.min(...a), max: (...a) => Math.max(...a),
};

export function parseFrenchNumber(raw) {
  if (typeof raw !== 'string') throw new Error('Nombre invalide.');
  // Thousands separators: space, narrow/no-break space, apostrophe between digits.
  let text = raw.trim().replace(/(?<=\d)[\s  '](?=\d)/gu, '');
  if (!/^[+-]?[\d.,]+$/u.test(text)) throw new Error(`Nombre invalide : ${raw}`);
  const lastComma = text.lastIndexOf(','), lastDot = text.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // The last separator is the decimal one, the other groups thousands.
    const decimal = lastComma > lastDot ? ',' : '.';
    text = text.split(decimal === ',' ? '.' : ',').join('').replace(decimal, '.');
  } else if (lastComma >= 0) {
    text = text.split(',').length === 2 ? text.replace(',', '.') : text.split(',').join('');
  } else if (lastDot >= 0 && text.split('.').length > 2) {
    text = text.split('.').join('');
  }
  const value = Number(text);
  if (!Number.isFinite(value)) throw new Error(`Nombre invalide : ${raw}`);
  return value;
}

export function formatFrenchNumber(value, maximumFractionDigits = 10) {
  if (!Number.isFinite(value)) throw new Error('Résultat non fini.');
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits }).format(value);
}

function tokenize(expression) {
  const tokens = [];
  let i = 0;
  const text = expression.replace(/(?<=\d)[\s  '](?=\d)/gu, '');
  while (i < text.length) {
    const char = text[i];
    if (/\s/u.test(char)) { i++; continue; }
    if (/[\d.,]/u.test(char)) {
      let j = i;
      while (j < text.length && /[\d.,]/u.test(text[j])) j++;
      tokens.push({ type: 'number', value: parseFrenchNumber(text.slice(i, j)) });
      i = j; continue;
    }
    if (/[a-zà-ÿ]/iu.test(char)) {
      let j = i;
      while (j < text.length && /[a-zà-ÿ]/iu.test(text[j])) j++;
      tokens.push({ type: 'name', value: text.slice(i, j).toLowerCase() });
      i = j; continue;
    }
    const op = { '×': '*', '÷': '/', '−': '-', ',': ',' }[char] || char;
    if ('+-*/^%(),;'.includes(op)) { tokens.push({ type: op }); i++; continue; }
    throw new Error(`Caractère non pris en charge : ${char}`);
  }
  return tokens;
}

/** Evaluate one arithmetic expression. Throws a French Error on bad input. */
export function calculate(expression) {
  if (typeof expression !== 'string' || !expression.trim()) throw new Error('Expression vide.');
  if (expression.length > MAX_LENGTH) throw new Error('Expression trop longue (500 caractères maximum).');
  const tokens = tokenize(expression);
  let pos = 0, depth = 0;
  const peek = () => tokens[pos];
  const eat = type => { if (peek()?.type === type) { pos++; return true; } return false; };
  const expect = type => { if (!eat(type)) throw new Error(`« ${type} » attendu dans l’expression.`); };

  function primary() {
    const token = peek();
    if (!token) throw new Error('Expression incomplète.');
    if (eat('-')) return -primary();
    if (eat('+')) return primary();
    if (eat('(')) {
      if (++depth > 32) throw new Error('Parenthèses trop imbriquées.');
      const value = additive(); expect(')'); depth--; return value;
    }
    if (token.type === 'number') { pos++; return token.value; }
    if (token.type === 'name') {
      pos++;
      if (token.value === 'pi') return Math.PI;
      const fn = FUNCTIONS[token.value];
      if (!fn) throw new Error(`Fonction inconnue : ${token.value}. Fonctions : ${Object.keys(FUNCTIONS).join(', ')}, pi.`);
      expect('(');
      const args = [additive()];
      while (eat(';') || eat(',')) args.push(additive());
      expect(')');
      if (args.length > 12) throw new Error('Trop d’arguments.');
      return fn(...args);
    }
    throw new Error('Expression invalide.');
  }
  function postfix() {
    let value = primary();
    while (eat('%')) value /= 100;
    return value;
  }
  function power() {
    const base = postfix();
    if (eat('^')) return base ** power();
    return base;
  }
  function multiplicative() {
    let value = power();
    for (;;) {
      if (eat('*')) value *= power();
      else if (eat('/')) { const divisor = power(); if (divisor === 0) throw new Error('Division par zéro.'); value /= divisor; }
      else return value;
    }
  }
  function additive() {
    let value = multiplicative();
    for (;;) {
      if (eat('+')) value += multiplicative();
      else if (eat('-')) value -= multiplicative();
      else return value;
    }
  }
  const result = additive();
  if (pos !== tokens.length) throw new Error('Expression invalide : partie en trop.');
  if (!Number.isFinite(result)) throw new Error('Résultat non fini (trop grand ou indéfini).');
  return result;
}

/** Tool-shaped wrapper: several expressions, French-formatted results. */
export function calculateExpressions(input) {
  const expressions = input?.expressions;
  if (!Array.isArray(expressions) || expressions.length < 1 || expressions.length > 20)
    throw new Error('Fournissez de 1 à 20 expressions.');
  return {
    results: expressions.map(expression => {
      const value = calculate(expression);
      return { expression, value, formatted: formatFrenchNumber(value) };
    }),
    note: 'Calcul déterministe, sans source externe. Les nombres français (1 234,56) sont acceptés.',
  };
}
