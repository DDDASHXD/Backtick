import rehypeParse from "rehype-parse"
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize"
import rehypeStringify from "rehype-stringify"
import { unified } from "unified"

/** Wrapper class for note preview and rich editor surfaces. */
export const NOTE_MD_SURFACE = "note-md-surface"

const styleAttribute = "style" as const

const withClassAndStyle = (tag: string) => [
  ...(defaultSchema.attributes?.[tag] ?? []),
  "className",
  styleAttribute,
]

/** Obsidian-like HTML allowlist: useful tags, no scripts/handlers. */
export const markdownHtmlSchema: SanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "aside",
    "input",
    "mark",
    "nav",
    "time",
    "kbd",
    "u",
    "s",
    "sub",
    "sup",
    "details",
    "summary",
    "figure",
    "figcaption",
    "section",
    "article",
    "header",
    "footer",
    "main",
    "abbr",
    "cite",
    "dfn",
    "samp",
    "var",
    "bdi",
    "bdo",
    "wbr",
    "ruby",
    "rt",
    "rp",
    "colgroup",
    "col",
  ],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] ?? []), "className", styleAttribute],
    a: [...(defaultSchema.attributes?.a ?? []), "className", styleAttribute],
    abbr: ["title", "className", styleAttribute],
    aside: [...(defaultSchema.attributes?.aside ?? []), "className", "dataAlert"],
    code: [
      ...(defaultSchema.attributes?.code ?? []),
      "className",
      "dataLineStart",
      "dataWrap",
      styleAttribute,
    ],
    col: ["span", styleAttribute],
    colgroup: ["span", styleAttribute],
    details: ["open", "className", styleAttribute],
    div: withClassAndStyle("div"),
    img: [...(defaultSchema.attributes?.img ?? []), "className", styleAttribute],
    input: [
      ...(defaultSchema.attributes?.input ?? []),
      ["type", "checkbox"],
      "checked",
      "disabled",
    ],
    kbd: withClassAndStyle("kbd"),
    li: [...(defaultSchema.attributes?.li ?? []), "className", styleAttribute],
    mark: [...(defaultSchema.attributes?.mark ?? []), "className", styleAttribute],
    nav: [
      ...(defaultSchema.attributes?.nav ?? []),
      "className",
      "ariaLabel",
      "dataMdToc",
    ],
    ol: [
      ...(defaultSchema.attributes?.ol ?? []),
      "className",
      "type",
      "start",
      styleAttribute,
    ],
    p: withClassAndStyle("p"),
    pre: [
      ...(defaultSchema.attributes?.pre ?? []),
      "className",
      "dataLineStart",
      styleAttribute,
    ],
    span: [...(defaultSchema.attributes?.span ?? []), "className", styleAttribute],
    table: withClassAndStyle("table"),
    td: [...(defaultSchema.attributes?.td ?? []), "className", styleAttribute, "colSpan", "rowSpan"],
    th: [...(defaultSchema.attributes?.th ?? []), "className", styleAttribute, "colSpan", "rowSpan"],
    time: [...(defaultSchema.attributes?.time ?? []), "className", "datetime"],
    ul: [...(defaultSchema.attributes?.ul ?? []), "className", styleAttribute],
  },
  strip: [...(defaultSchema.strip ?? []), "script", "style", "iframe", "object", "embed"],
  clobber: defaultSchema.clobber,
  clobberPrefix: defaultSchema.clobberPrefix,
  protocols: defaultSchema.protocols,
  ancestors: defaultSchema.ancestors,
  required: defaultSchema.required,
}

const sanitizePipeline = () =>
  unified()
    .use(rehypeParse, { fragment: true })
    .use(rehypeSanitize, markdownHtmlSchema)
    .use(rehypeStringify)

/** Sanitize an HTML fragment for note preview / rich widgets. */
export const sanitizeHtmlFragment = (html: string) => {
  if (!html.trim()) return ""
  try {
    return String(sanitizePipeline().processSync(html))
  } catch {
    return ""
  }
}

/** True when a syntax node is inline/block HTML from the Markdown parser. */
export const isMarkdownHtmlNode = (name: string) =>
  name === "HTMLBlock" || name === "HTMLTag" || name === "HTML"

const VOID_OR_SELF_CLOSING = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
])

const openTagName = (text: string) => {
  const match = /^<([A-Za-z][\w:-]*)(?:\s[^>]*)?\/?\s*>$/.exec(text)
  return match ? match[1].toLowerCase() : null
}

const isSelfClosingTag = (text: string, name: string) =>
  /\/\s*>$/.test(text) || VOID_OR_SELF_CLOSING.has(name)

const closeTagName = (text: string) => {
  const match = /^<\/([A-Za-z][\w:-]*)\s*>$/.exec(text)
  return match ? match[1].toLowerCase() : null
}

/**
 * Pair Lezer HTMLTag tokens into replaceable inline ranges so
 * `<kbd>Tab</kbd>` becomes one widget instead of two tag stubs.
 */
export const findPairedInlineHtmlRanges = (
  tags: readonly { from: number; to: number; text: string }[],
): { from: number; to: number }[] => {
  const ranges: { from: number; to: number }[] = []
  const used = new Set<number>()

  for (let i = 0; i < tags.length; i++) {
    if (used.has(i)) continue
    const open = tags[i]
    const name = openTagName(open.text)
    if (!name) continue
    if (isSelfClosingTag(open.text, name)) {
      ranges.push({ from: open.from, to: open.to })
      used.add(i)
      continue
    }

    let depth = 1
    for (let j = i + 1; j < tags.length; j++) {
      if (used.has(j)) continue
      const candidate = tags[j]
      const close = closeTagName(candidate.text)
      const reopen = openTagName(candidate.text)
      if (close === name) {
        depth -= 1
        if (depth === 0) {
          ranges.push({ from: open.from, to: candidate.to })
          for (let k = i; k <= j; k++) used.add(k)
          break
        }
      } else if (
        reopen === name &&
        !isSelfClosingTag(candidate.text, name)
      ) {
        depth += 1
      }
    }
  }

  return ranges
}
