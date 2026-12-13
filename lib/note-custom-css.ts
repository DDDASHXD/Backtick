import { NOTE_MD_SURFACE } from "@/lib/markdown-html"

export const NOTE_CUSTOM_CSS_LIMIT = 50_000

/** Drop CSS that could escape the note surface or load remote assets. */
export const scrubCustomCss = (css: string) =>
  css
    .replace(/\u0000/g, "")
    .replace(/<\/style/gi, "<\\/style")
    .replace(/@import\b[^;{}]*;?/gi, "")
    .replace(/expression\s*\(/gi, "/* expression removed */(")
    .replace(/-moz-binding\s*:/gi, "/* -moz-binding removed */:")
    .replace(/behavior\s*:/gi, "/* behavior removed */:")
    .replace(/url\s*\(\s*['"]?\s*javascript:/gi, "url(invalid:")
    .slice(0, NOTE_CUSTOM_CSS_LIMIT)

const isKeyframesStep = (selector: string) => {
  const trimmed = selector.trim()
  return (
    trimmed === "from" ||
    trimmed === "to" ||
    /^\d+(\.\d+)?%$/.test(trimmed)
  )
}

/** HackMD content wrappers → this app's note surface (+ rich editor width). */
const hackmdSurfaceAliases = new Set([".markdown-body", ".ui-infobar"])

const rewriteHackmdSurfaceSelector = (selector: string, scope: string) => {
  for (const alias of hackmdSurfaceAliases) {
    if (selector === alias) {
      // Rich preview width lives on .cm-content; book/preview use the surface.
      return `${scope}, ${scope} .cm-content`
    }
    if (selector.startsWith(`${alias} `) || selector.startsWith(`${alias}.`)) {
      return scope + selector.slice(alias.length)
    }
  }
  return null
}

const scopeSelectorList = (selectors: string, scope: string) =>
  selectors
    .split(",")
    .map((part) => {
      const selector = part.trim()
      if (!selector) return selector
      if (isKeyframesStep(selector)) return selector
      if (selector.includes(scope)) return selector
      if (selector === ":root" || selector === "html" || selector === "body")
        return scope
      const hackmd = rewriteHackmdSurfaceSelector(selector, scope)
      if (hackmd) return hackmd
      return `${scope} ${selector}`
    })
    .join(", ")

const closingBrace = (source: string, open: number) => {
  let depth = 1
  let cursor = open + 1
  while (cursor < source.length && depth > 0) {
    const char = source[cursor]
    if (char === "{") depth += 1
    else if (char === "}") depth -= 1
    cursor += 1
  }
  return cursor
}

/**
 * Prefix selectors so note CSS only applies under the markdown surface.
 * Handles nested @media / @supports blocks; leaves @keyframes steps alone.
 */
export const scopeNoteCss = (
  css: string,
  scope = `.${NOTE_MD_SURFACE}`,
): string => {
  const source = scrubCustomCss(css)
  if (!source.trim()) return ""

  let output = ""
  let index = 0
  while (index < source.length) {
    const open = source.indexOf("{", index)
    if (open === -1) {
      output += source.slice(index)
      break
    }

    const preamble = source.slice(index, open)
    const atMatch = /(@[a-zA-Z-]+[^{]*)$/.exec(preamble)
    if (atMatch) {
      const atRule = atMatch[1]!.trimStart()
      const leading = preamble.slice(0, atMatch.index)
      output += leading
      const close = closingBrace(source, open)
      const inner = source.slice(open + 1, close - 1)
      if (atRule.toLowerCase().startsWith("@keyframes")) {
        output += atRule + "{" + inner + "}"
      } else {
        output += atRule + "{" + scopeNoteCss(inner, scope) + "}"
      }
      index = close
      continue
    }

    output += scopeSelectorList(preamble, scope) + "{"
    const close = closingBrace(source, open)
    output += source.slice(open + 1, close)
    index = close
  }
  return output
}

export const normalizeCustomCss = (value: unknown) => {
  if (typeof value !== "string") return null
  return scrubCustomCss(value)
}
