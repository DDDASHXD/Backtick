import { markdownBody } from "./markdown-frontmatter"

type Amount = { from: number; to: number; text: string }
const number = String.raw`(?:(?:\d+\s+)?\d+\/\d+|(?:\d+\s*)?[¼½¾⅓⅔⅛⅜⅝⅞]|\d+(?:[.,]\d+)?)`
const units = [
  "kg|mg|g|ml|cl|dl|l|cm|kilograms?|grams?|millilit(?:er|re)s?|lit(?:er|re)s?",
  "fl\\s*oz|oz|lbs?|ounces?|pounds?|pints?|quarts?|gallons?|cups?|tbsp|tsp|tablespoons?|teaspoons?",
  "cloves?|cans?|slices?|sticks?|pinch(?:es)?|bunch(?:es)?|pieces?|pcs",
  "tsk|spsk|spk|stk|fed|dåser?|knivspids|EL|TL|tazas?|cucharadas?|cucharaditas?",
].join("|")
const ingredient = new RegExp(
  String.raw`^(\s*(?:[-*+]\s+(?:\[[ xX]\]\s+)?)?)((${number})(?:\s*[-–]\s*(${number}))?(?:\s*((?:${units})\.?|\[[^\]]+\]))?)\s+(.+)$`,
  "iu",
)
const key = (name: string) => name.trim().normalize().toLowerCase()
const fractions: Record<string, number> = {
  "¼": 1 / 4,
  "½": 1 / 2,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
}
function quantity(value: string) {
  const glyph = fractions[value.slice(-1)]
  if (glyph) return Number(value.slice(0, -1)) + glyph
  const parts = value.split(/\s+/)
  const [n, d = 1] = parts.pop()!.replace(",", ".").split("/").map(Number)
  return Number(parts[0] ?? 0) + n / d
}

const ingredientHeadings = new Set([
  "ingredients",
  "ingredienser",
  "ingredientes",
  "ingrédients",
  "zutaten",
  "ingredienti",
  "材料",
])
const methodHeadings = new Set([
  "method",
  "instructions",
  "directions",
  "steps",
  "preparation",
  "fremgangsmåde",
  "préparation",
  "preparación",
  "modo de preparo",
  "zubereitung",
  "procedimento",
  "作り方",
])

// Shared notes should format identically on the server and in every editor.
function recipeFormat(header: string, body: string) {
  const locale = /^locale:[ \t]*["']?([\w-]+)["']?[ \t]*$/im.exec(header)?.[1]
  const fallback = /^(?:#{1,6}\s+)?ingredienser:?[ \t]*$/im.test(body)
    ? "da"
    : "en"
  const options = { maximumFractionDigits: 3, useGrouping: false }
  try {
    if (locale && Intl.NumberFormat.supportedLocalesOf(locale).length)
      return new Intl.NumberFormat(locale, options)
  } catch {
    // Invalid locale tags are common while typing frontmatter.
  }
  return new Intl.NumberFormat(fallback, options)
}

export function parseRecipe(source: string) {
  const body = markdownBody(source)
  if (body === source) return
  const offset = source.length - body.length
  const header = source.slice(0, offset)
  if (!/^type:[ \t]*recipe[ \t]*$/im.test(header)) return
  const field = /^(?:portions|servings):[ \t]*(\d+)[ \t]*$/im.exec(header)
  const base = Number(
    /^(?:basePortions|baseServings):[ \t]*(\d+)[ \t]*$/im.exec(header)?.[1] ??
      4,
  )
  const portions = Number(field?.[1])
  if (
    !field ||
    !Number.isSafeInteger(portions) ||
    portions < 1 ||
    !Number.isSafeInteger(base) ||
    base < 1
  )
    return
  const from = field.index + field[0].indexOf(field[1])
  const format = recipeFormat(header, body)
  const ingredientsTitle = key(
    /^ingredientsHeading:[ \t]*(.+)$/im.exec(header)?.[1] ?? "",
  )
  const methodTitle = key(
    /^methodHeading:[ \t]*(.+)$/im.exec(header)?.[1] ?? "",
  )
  const scale = (value: string) => {
    const result = (quantity(value) * portions) / base
    return Number.isFinite(result) ? format.format(result) : null
  }

  const amounts: Amount[] = []
  const names = new Map<string, string | null>()
  let heading = -1
  let section = ""
  let fence = ""
  for (const line of body.matchAll(/[^\r\n]+/g)) {
    const raw = line[0]
    const start = offset + line.index
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && raw.trim() === marker) fence = ""
      continue
    }
    if (marker) {
      fence = marker
      continue
    }
    const label = key(raw.replace(/^#{1,6}\s+/, "").replace(/[:：]\s*$/, ""))
    const isIngredients = ingredientsTitle
      ? label === ingredientsTitle
      : ingredientHeadings.has(label)
    const isMethod = methodTitle
      ? label === methodTitle
      : methodHeadings.has(label)
    if (isIngredients || isMethod) {
      section = isIngredients ? "ingredients" : "method"
      if (section === "ingredients" && heading < 0) heading = start + raw.length
      continue
    }
    if (/^#{1,2}\s/.test(raw)) section = ""
    if (section === "ingredients") {
      const match = ingredient.exec(raw)
      if (!match) continue
      const [, prefix, token, low, high, unit, name] = match
      const min = scale(low)
      const max = high && scale(high)
      if (!min || (high && !max)) continue
      const text =
        min +
        (max ? "–" + max : "") +
        (unit ? " " + unit.replace(/^\[|\]$/g, "") : "")
      const from = start + prefix.length
      amounts.push({ from, to: from + token.length, text })
      names.set(key(name), names.has(key(name)) ? null : text)
    } else if (section === "method") {
      for (const ref of raw.matchAll(/`+[^`]*`+|\{\{([^{}]+)\}\}/g)) {
        if (!ref[1]) continue
        const text = names.get(key(ref[1]))
        const from = start + ref.index
        if (text) amounts.push({ from, to: from + ref[0].length, text })
      }
    }
  }
  if (heading < 0) return
  return { portions, from, to: from + field[1].length, heading, amounts }
}

export function renderRecipe(source: string) {
  const recipe = parseRecipe(source)
  if (!recipe) return source
  let cursor = 0
  let result = ""
  for (const { from, to, text } of recipe.amounts) {
    result += source.slice(cursor, from) + text
    cursor = to
  }
  return result + source.slice(cursor)
}

// A task marker in the rendered book may follow several resized amounts.
export function recipeSourceOffset(source: string, position: number) {
  let offset = position
  for (const { from, to, text } of parseRecipe(source)?.amounts ?? []) {
    if (from >= offset) break
    offset += to - from - text.length
  }
  return offset
}
