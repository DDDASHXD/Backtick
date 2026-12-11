import type { Element, ElementContent, Root as HastRoot, Text } from "hast"
import type { Code, Root } from "mdast"
import { visit } from "unist-util-visit"

export type FenceOptions = {
  language?: string
  startLine?: number
  wrap: boolean
}

/** Parse HackMD fence info such as `python=6 wrap`. */
export const parseFenceInfo = (
  lang?: string | null,
  meta?: string | null,
): FenceOptions => {
  const raw = [lang, meta].filter(Boolean).join(" ").trim()
  if (!raw) return { wrap: false }

  const tokens = raw.split(/\s+/)
  let language: string | undefined
  let startLine: number | undefined
  let wrap = false

  for (const token of tokens) {
    if (/^wrap$/i.test(token)) {
      wrap = true
      continue
    }
    const numbered = /^([^=\s]+)=(\d+)$/.exec(token)
    if (numbered?.[1] && numbered[2]) {
      language = numbered[1]
      startLine = Number(numbered[2])
      continue
    }
    if (!language) language = token
  }

  return { language, startLine, wrap }
}

/** Normalize `lang=N` / `wrap` fence options onto the code node. */
export const remarkCodeFenceOptions = () => {
  return (tree: Root) => {
    visit(tree, "code", (node: Code) => {
      const options = parseFenceInfo(node.lang, node.meta)
      if (options.language) node.lang = options.language
      else if (node.lang && /=\d+$/.test(node.lang)) node.lang = undefined
      node.meta = undefined

      if (!options.startLine && !options.wrap) return
      // Keep language-* on the code node for rehype-highlight; only attach
      // fence options as data attributes here.
      const data = node.data || (node.data = {})
      const props = (data.hProperties || (data.hProperties = {})) as Record<
        string,
        unknown
      >
      if (options.startLine) props.dataLineStart = options.startLine
      if (options.wrap) props.dataWrap = "true"
    })
  }
}

const text = (value: string): Text => ({ type: "text", value })

const lineElement = (value: string, trailingBreak: boolean): ElementContent[] => {
  const line: Element = {
    type: "element",
    tagName: "span",
    properties: { className: ["md-code-line"] },
    children: value ? [text(value)] : [],
  }
  return trailingBreak ? [line, text("\n")] : [line]
}

const splitCodeLines = (node: Element) => {
  const lines: string[] = []
  let current = ""
  const flush = () => {
    lines.push(current)
    current = ""
  }

  const walk = (children: ElementContent[]) => {
    for (const child of children) {
      if (child.type === "text") {
        const parts = child.value.split("\n")
        for (let index = 0; index < parts.length; index++) {
          current += parts[index] ?? ""
          if (index < parts.length - 1) flush()
        }
        continue
      }
      if (child.type === "element") {
        // Keep highlighted tokens inside the current line buffer as HTML via
        // a temporary holder; flatten by reading text for numbering wrappers.
        const gather = (el: ElementContent): string => {
          if (el.type === "text") return el.value
          if (el.type !== "element") return ""
          return el.children.map(gather).join("")
        }
        const value = gather(child)
        const parts = value.split("\n")
        for (let index = 0; index < parts.length; index++) {
          current += parts[index] ?? ""
          if (index < parts.length - 1) flush()
        }
      }
    }
  }

  walk(node.children)
  flush()
  // A trailing newline in the source creates an empty final line; drop it.
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop()

  // Prefer preserving highlight spans when the source has no nested newlines
  // inside tokens (common). Rebuild from original children when possible.
  const raw = node.children
  const hasNestedBreak = raw.some(
    (child) =>
      child.type === "element" &&
      child.children.some(
        (inner) => inner.type === "text" && inner.value.includes("\n"),
      ),
  )
  if (!hasNestedBreak) {
    const rebuilt: ElementContent[] = []
    let buffer: ElementContent[] = []
    const pushLine = (trailingBreak: boolean) => {
      rebuilt.push({
        type: "element",
        tagName: "span",
        properties: { className: ["md-code-line"] },
        children: buffer,
      })
      if (trailingBreak) rebuilt.push(text("\n"))
      buffer = []
    }
    for (const child of raw) {
      if (child.type === "text" && child.value.includes("\n")) {
        const parts = child.value.split("\n")
        for (let index = 0; index < parts.length; index++) {
          if (parts[index]) buffer.push(text(parts[index]!))
          if (index < parts.length - 1) pushLine(true)
        }
      } else {
        buffer.push(child)
      }
    }
    if (buffer.length || !rebuilt.length) pushLine(false)
    // Drop a trailing empty line created by a final newline.
    const last = rebuilt[rebuilt.length - 1]
    if (
      last?.type === "element" &&
      last.tagName === "span" &&
      last.children.length === 0 &&
      rebuilt.length > 2
    ) {
      rebuilt.pop()
      if (rebuilt[rebuilt.length - 1]?.type === "text") rebuilt.pop()
    }
    node.children = rebuilt
    return
  }

  node.children = lines.flatMap((line, index) =>
    lineElement(line, index < lines.length - 1),
  )
}

/** Move fence options onto `pre` and wrap numbered lines after highlighting. */
export const rehypeCodeFence = () => (tree: HastRoot) => {
  visit(tree, "element", (node: Element) => {
    if (node.tagName !== "pre") return
    const code = node.children.find(
      (child): child is Element =>
        child.type === "element" && child.tagName === "code",
    )
    if (!code) return

    const className = new Set<string>([
      ...((node.properties.className as string[] | undefined) ?? []),
      ...((code.properties.className as string[] | undefined) ?? []).filter(
        (name) => name === "md-code-numbered" || name === "md-code-wrap",
      ),
    ])
    const start = code.properties.dataLineStart
    const wrap =
      code.properties.dataWrap === true || code.properties.dataWrap === "true"
    if (typeof start === "number" || typeof start === "string") {
      className.add("md-code-numbered")
      node.properties.style = [
        typeof node.properties.style === "string" ? node.properties.style : "",
        `--md-code-start: ${start}`,
      ]
        .filter(Boolean)
        .join("; ")
      node.properties.dataLineStart = start
    }
    if (wrap) className.add("md-code-wrap")
    if (className.size) node.properties.className = [...className]

    code.properties.className = (
      (code.properties.className as string[] | undefined) ?? []
    ).filter((name) => name !== "md-code-numbered" && name !== "md-code-wrap")
    delete code.properties.dataLineStart
    delete code.properties.dataWrap
    delete code.properties.style

    if (className.has("md-code-numbered")) splitCodeLines(code)
  })
}
