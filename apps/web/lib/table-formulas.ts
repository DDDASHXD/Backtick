// Formulas are note content. Parse a closed grammar and never execute JavaScript.
type Scalar = string | number | boolean | null;
type Value = Scalar | Scalar[];
type Expression = () => Value;
type Reference = { row: number; col: number };
const fail = (code = "#VALUE!"): never => {
  throw new Error(code);
};
const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const literal = (text: string): Scalar =>
  !text ? null : numeric.test(text) ? Number(text) : text;
const scalar = (v: Value): Scalar => (Array.isArray(v) ? v[0] : v);
const number = (v: Scalar) =>
  typeof v === "string" && !numeric.test(v) ? fail() : Number(v);
const truth = (v: Scalar) =>
  typeof v === "string" ? v.toUpperCase() === "TRUE" : Boolean(v);
const string = (v: Scalar) =>
  typeof v === "boolean" ? String(v).toUpperCase() : String(v ?? "");
export function columnName(index: number) {
  let name = "";
  for (let i = index + 1; i > 0; i = Math.floor((i - 1) / 26))
    name = String.fromCharCode(65 + ((i - 1) % 26)) + name;
  return name;
}
export function reference(token: string): Reference {
  const match = /^\$?([A-Z]+)\$?([1-9]\d*)$/i.exec(token);
  if (!match) return fail("#REF!");
  let col = 0;
  for (const letter of match[1].toUpperCase())
    col = col * 26 + letter.charCodeAt(0) - 64;
  if (col > 16384 || +match[2] > 1048576) return fail("#REF!");
  return { row: +match[2], col: col - 1 };
}
const precedence: Record<string, number> = {
  "=": 1,
  "<>": 1,
  "<": 1,
  ">": 1,
  "<=": 1,
  ">=": 1,
  "&": 2,
  "+": 3,
  "-": 3,
  "*": 4,
  "/": 4,
  "^": 5,
};
function binary(op: string, a: Scalar, b: Scalar): Scalar {
  if (op === "&") {
    const value = string(a) + string(b);
    return value.length > 32767 ? fail() : value;
  }
  if (precedence[op] === 1) {
    const x =
      typeof a === "string"
        ? a.toUpperCase()
        : (a ?? (typeof b === "string" ? "" : 0));
    const y =
      typeof b === "string"
        ? b.toUpperCase()
        : (b ?? (typeof a === "string" ? "" : 0));
    switch (op) {
      case "=":
        return x === y;
      case "<>":
        return x !== y;
      case ">":
        return x > y;
      case "<":
        return x < y;
      case ">=":
        return x >= y;
      case "<=":
        return x <= y;
    }
  }
  const x = number(a),
    y = number(b);
  if (op === "/" && !y) return fail("#DIV/0!");
  const result =
    op === "+"
      ? x + y
      : op === "-"
        ? x - y
        : op === "*"
          ? x * y
          : op === "/"
            ? x / y
            : x ** y;
  return Number.isFinite(result) ? result : fail("#NUM!");
}

function criterion(value: Scalar) {
  const [, op = "=", raw] = /^(<>|>=|<=|=|<|>)?(.*)$/.exec(string(value))!;
  const target = literal(raw);
  if ((op === "=" || op === "<>") && /[?*~]/.test(raw)) {
    const tokens = raw.toUpperCase().match(/~[?*~]|./g)!;
    return (cell: Scalar) => {
      if (typeof cell !== "string") return op === "<>";
      const text = cell.toUpperCase();
      if (tokens.length * text.length > 1000000) return fail();
      let i = 0,
        j = 0,
        star = -1,
        retry = 0;
      while (i < text.length) {
        const t = tokens[j];
        if (t === "*") {
          star = j++;
          retry = i;
        } else if (t === "?" || t?.slice(-1) === text[i]) {
          i++;
          j++;
        } else if (star >= 0) {
          j = star + 1;
          i = ++retry;
        } else return op === "<>";
      }
      return tokens.slice(j).every((t) => t === "*") === (op === "=");
    };
  }
  return (cell: Scalar) =>
    target === null && (op === "=" || op === "<>")
      ? (cell === null || cell === "") === (op === "=")
      : Boolean(binary(op, cell, target));
}

function call(name: string, args: Expression[], now: Date): Value {
  const get = (i: number) => scalar(args[i]?.() ?? null);
  if (name === "IF") return truth(get(0)) ? args[1]() : (args[2]?.() ?? false);
  if (name === "IFERROR") {
    try {
      return args[0]();
    } catch {
      return args[1]();
    }
  }
  if (name === "TODAY" || name === "NOW") {
    const pad = (n: number) => String(n).padStart(2, "0");
    const date =
      now.getFullYear() +
      "-" +
      pad(now.getMonth() + 1) +
      "-" +
      pad(now.getDate());
    return name === "TODAY"
      ? date
      : date +
          " " +
          [now.getHours(), now.getMinutes(), now.getSeconds()]
            .map(pad)
            .join(":");
  }
  if (name === "TRIM") return string(get(0)).trim().replace(/ +/g, " ");
  if (name === "TEXTSPLIT") {
    const delimiter = string(get(1));
    if (!delimiter) return fail();
    return string(get(0)).split(delimiter, 16385);
  }
  const values = args.map((arg) => arg());
  const flat = values.flat();
  if (name === "VSTACK" || name === "HSTACK") return flat;
  if (name === "AND") return flat.every(truth);
  if (name === "OR") return flat.some(truth);
  if (name === "COUNTA") return flat.filter((v) => v !== null).length;
  let selected = flat;
  const conditional = /^(SUM|COUNT|AVERAGE)IF(S?)$/.exec(name);
  if (conditional) {
    const [, base, multi] = conditional;
    const hasTarget = multi && base !== "COUNT";
    const pairs = multi ? values.slice(hasTarget ? 1 : 0) : values.slice(0, 2);
    const targets = [multi ? values[0] : (values[2] ?? values[0])].flat();
    if (!pairs.length || pairs.length % 2) return fail();
    const filters: ((index: number) => boolean)[] = [];
    for (let i = 0; i < pairs.length; i += 2) {
      const cells = [pairs[i]].flat(),
        matches = criterion(scalar(pairs[i + 1]));
      if (cells.length !== targets.length) return fail();
      filters.push((index: number) => matches(cells[index]));
    }
    selected = targets.filter((_, index) =>
      filters.every((filter) => filter(index)),
    );
    if (base === "COUNT") return selected.length;
    name = base;
  }
  const nums = selected.filter((v): v is number => typeof v === "number");
  const sum = nums.reduce((a, b) => a + b, 0);
  switch (name) {
    case "SUM":
      return sum;
    case "COUNT":
      return nums.length;
    case "AVERAGE":
      return nums.length ? sum / nums.length : fail("#DIV/0!");
    case "MIN":
      return nums.length ? nums.reduce((a, b) => Math.min(a, b)) : 0;
    case "MAX":
      return nums.length ? nums.reduce((a, b) => Math.max(a, b)) : 0;
    default:
      return fail("#NAME?");
  }
}

export function sheetPrefix(name: string) {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name)
    ? name + "!"
    : "'" + name.replaceAll("'", "''") + "'!";
}

export function sheetName(prefix: string) {
  return prefix.startsWith("'")
    ? prefix.slice(1, -2).replaceAll("''", "'")
    : prefix.slice(0, -1);
}

function parse(
  source: string,
  read: (start: Reference, end?: Reference, sheet?: string) => Value,
  now: Date,
) {
  const tokens =
    source
      .slice(1)
      .match(
        /"(?:[^"]|"")*"|(?:'(?:[^']|'')+'|[a-z_][a-z0-9_.]*)!|#REF!|\$?[a-z]+\$?\d+|[a-z]+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|<=|>=|<>|\S/gi,
      ) ?? [];
  if (tokens.length > 2048) return fail();
  let index = 0;
  function take(token: string) {
    if (tokens[index] !== token) return false;
    index++;
    return true;
  }
  function atom(): Expression {
    if (take("(")) {
      const inner = expression();
      if (!take(")")) return fail();
      return inner;
    }
    if (take("-") || take("+")) {
      const sign = tokens[index - 1] === "-" ? -1 : 1,
        inner = atom();
      return () => sign * number(scalar(inner()));
    }
    const token = tokens[index++];
    if (!token) return fail();
    if (token.endsWith("!") && token !== "#REF!") {
      const start = reference(tokens[index++]);
      const end = take(":") ? reference(tokens[index++]) : undefined;
      return () => read(start, end, sheetName(token));
    }
    if (token === "#REF!") return () => fail("#REF!");
    if (token.startsWith('"') && token.length >= 2)
      return () => token.slice(1, -1).replaceAll('""', '"');
    if (numeric.test(token)) return () => Number(token);
    const name = token.toUpperCase();
    if (name === "TRUE" || name === "FALSE") return () => name === "TRUE";
    if (take("(")) {
      const args: Expression[] = [];
      if (!take(")")) {
        do {
          args.push(expression());
        } while (take(",") || take(";"));
        if (!take(")")) return fail();
      }
      return () => call(name, args, now);
    }
    const start = reference(token),
      end = take(":") ? reference(tokens[index++]) : undefined;
    return () => read(start, end);
  }
  function expression(min = 1): Expression {
    let left = atom();
    while (true) {
      const op = tokens[index];
      const prev = left;
      if (take("%")) {
        left = () => number(scalar(prev())) / 100;
        continue;
      }
      if (!Object.hasOwn(precedence, op) || precedence[op] < min) break;
      index++;
      const right = expression(precedence[op] + 1);
      left = () => binary(op, scalar(prev()), scalar(right()));
    }
    return left;
  }
  const result = expression();
  if (index !== tokens.length) return fail();
  return result();
}

// Row zero holds Markdown headings. A1 is the first data cell.
export function calculateTable(rows: string[][], now = new Date()) {
  return calculateWorkbook([{ name: "Table 1", rows }], now)[0];
}
export function calculateWorkbook(
  sheets: { name: string; rows: string[][] }[],
  now = new Date(),
) {
  const names = new Map(sheets.map(({ name }, i) => [name.toUpperCase(), i]));
  const cache = new Map<string, Scalar | Error>(),
    active = new Set<string>();
  let budget = 1000000;
  function read(sheet: number, start: Reference, end?: Reference): Value {
    if (!end) return cell(sheet, start.row, start.col);
    if (
      (Math.abs(start.row - end.row) + 1) *
        (Math.abs(start.col - end.col) + 1) >
      budget
    )
      return fail("#NUM!");
    const result: Scalar[] = [];
    for (
      let r = Math.min(start.row, end.row);
      r <= Math.max(start.row, end.row);
      r++
    ) {
      for (
        let c = Math.min(start.col, end.col);
        c <= Math.max(start.col, end.col);
        c++
      ) {
        if (--budget < 0) return fail("#NUM!");
        result.push(cell(sheet, r, c));
      }
    }
    return result;
  }
  function cell(sheet: number, row: number, col: number): Scalar {
    const rows = sheets[sheet].rows;
    const prefix = sheet + "," + row + ",";
    const key = prefix + col;
    const cached = cache.get(key);
    if (cached instanceof Error) throw cached;
    if (cached !== undefined) return cached;
    const raw = rows[row]?.[col] ?? "";
    if (!raw.startsWith("=")) return literal(raw);
    if (raw.length > 32767) return fail("#VALUE!");
    if (active.has(key)) return fail("#CYCLE!");
    active.add(key);
    try {
      const value = parse(
        raw,
        (start, end, name) => {
          const target =
            name === undefined ? sheet : names.get(name.toUpperCase());
          if (target === undefined) return fail("#REF!");
          return read(target, start, end);
        },
        now,
      );
      if (Array.isArray(value)) {
        if (
          value.length > rows[row].length - col ||
          value
            .slice(1)
            .some(
              (_, i) =>
                rows[row][col + i + 1] || cache.has(prefix + (col + i + 1)),
            )
        )
          return fail("#SPILL!");
        value.slice(1).forEach((v, i) => cache.set(prefix + (col + i + 1), v));
      }
      const result = scalar(value) ?? 0;
      cache.set(key, result);
      return result;
    } catch (error) {
      const problem =
        error instanceof Error && error.message.startsWith("#")
          ? error
          : new Error("#VALUE!");
      cache.set(key, problem);
      throw problem;
    } finally {
      active.delete(key);
    }
  }
  // Resolve spills before other rows read cells that look empty in Markdown.
  for (const [sheet, { rows }] of sheets.entries())
    for (const [r, row] of rows.entries()) {
      for (const [c, raw] of row.entries()) {
        if (/^=.*\bTEXTSPLIT\s*\(/i.test(raw)) {
          try {
            cell(sheet, r, c);
          } catch {
            /* Cached errors display with the cell. */
          }
        }
      }
    }
  return sheets.map(({ rows }, sheet) =>
    rows.map((row, r) =>
      row.map((raw, c) => {
        if (raw && !raw.startsWith("=")) return raw;
        try {
          return string(cell(sheet, r, c));
        } catch (error) {
          return (error as Error).message;
        }
      }),
    ),
  );
}
