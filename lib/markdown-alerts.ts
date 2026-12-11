import type {
  BlockContent,
  Blockquote,
  Paragraph,
  PhrasingContent,
  Root,
  Text,
} from "mdast"
import { visit } from "unist-util-visit"

export const ALERT_TYPES = [
  "note",
  "tip",
  "important",
  "warning",
  "caution",
] as const

export type AlertType = (typeof ALERT_TYPES)[number]

const alertTypes = new Set<string>(ALERT_TYPES)

export const isAlertType = (value: string): value is AlertType =>
  alertTypes.has(value)

const ALERT_MARKER = /^\[!(note|tip|important|warning|caution)\](?:[ \t]+|(?=$))/i

const firstText = (
  nodes: PhrasingContent[],
): { node: Text; index: number } | undefined => {
  for (let index = 0; index < nodes.length; index++) {
    const child = nodes[index]
    if (child?.type === "text" && child.value.trim())
      return { node: child, index }
    if (child?.type === "text") continue
    return undefined
  }
}

const stripAlertMarker = (
  paragraph: Paragraph,
): { type: AlertType; paragraph: Paragraph | undefined } | undefined => {
  const text = firstText(paragraph.children)
  if (!text) return
  const leading = text.node.value.match(/^\s*/)?.[0] ?? ""
  const rest = text.node.value.slice(leading.length)
  const match = ALERT_MARKER.exec(rest)
  if (!match?.[1]) return
  const type = match[1].toLowerCase()
  if (!isAlertType(type)) return

  const after = rest.slice(match[0].length)
  const children = [...paragraph.children]
  if (after) {
    children[text.index] = { type: "text", value: leading + after }
  } else {
    children.splice(text.index, 1)
    while (children[0]?.type === "text" && !children[0].value.trim()) {
      children.shift()
    }
  }
  return {
    type,
    paragraph: children.length
      ? { type: "paragraph", children }
      : undefined,
  }
}

export type AlertRange = {
  from: number
  to: number
  type: AlertType
  inner: string
}

export type ParsedAlert = {
  type: AlertType
  inner: string
}

const ALERT_OPEN =
  /^>[ \t]*\[!(note|tip|important|warning|caution)\](?:[ \t]+(.*))?$/i
const QUOTE_CONTINUE = /^>[ \t]?(.*)$/

/** Parse a Blockquote's source (including `>` markers) as a HackMD alert. */
export const parseAlertBlockquote = (
  source: string,
): ParsedAlert | undefined => {
  const lines = source.replace(/\n$/, "").split("\n")
  if (!lines.length) return
  const first = ALERT_OPEN.exec(lines[0] ?? "")
  if (!first?.[1] || !isAlertType(first[1].toLowerCase())) return
  const parts: string[] = first[2] ? [first[2]] : []
  for (const line of lines.slice(1)) {
    const cont = QUOTE_CONTINUE.exec(line)
    if (!cont) return
    parts.push(cont[1] ?? "")
  }
  return {
    type: first[1].toLowerCase() as AlertType,
    inner: parts.join("\n").replace(/^\n+|\n+$/g, ""),
  }
}

/** Line-based alert ranges for the rich CodeMirror preview (skips fenced code). */
export const findAlertRanges = (source: string): AlertRange[] => {
  const ranges: AlertRange[] = []
  const lines = source.split(/\n/)
  let offset = 0
  let fence: string | undefined
  let open:
    | { type: AlertType; from: number; parts: string[]; to: number }
    | undefined

  const flush = () => {
    if (!open) return
    ranges.push({
      from: open.from,
      to: open.to,
      type: open.type,
      inner: open.parts.join("\n").replace(/^\n+|\n+$/g, ""),
    })
    open = undefined
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? ""
    const lineStart = offset
    const lineEnd = offset + line.length
    const nextOffset = lineEnd + (index < lines.length - 1 ? 1 : 0)

    const fenceOpen = /^(`{3,}|~{3,})/.exec(line)
    if (fence) {
      if (line.startsWith(fence)) fence = undefined
      flush()
      offset = nextOffset
      continue
    }
    if (fenceOpen) {
      flush()
      fence = fenceOpen[1]
      offset = nextOffset
      continue
    }

    const alert = ALERT_OPEN.exec(line)
    if (alert?.[1] && isAlertType(alert[1].toLowerCase())) {
      flush()
      open = {
        type: alert[1].toLowerCase() as AlertType,
        from: lineStart,
        to: lineEnd,
        parts: alert[2] ? [alert[2]] : [],
      }
      offset = nextOffset
      continue
    }

    if (open) {
      const cont = QUOTE_CONTINUE.exec(line)
      if (cont) {
        open.parts.push(cont[1] ?? "")
        open.to = lineEnd
        offset = nextOffset
        continue
      }
      flush()
    }

    offset = nextOffset
  }

  flush()
  return ranges
}

/** Map HackMD `> [!Note]` quote alerts onto styled asides. */
export const remarkQuoteAlerts = () => {
  return (tree: Root) => {
    visit(tree, "blockquote", (node: Blockquote, index, parent) => {
      if (!parent || typeof index !== "number") return
      const firstIndex = node.children.findIndex(
        (child) => child.type === "paragraph",
      )
      if (firstIndex === -1) return
      const first = node.children[firstIndex]
      if (first?.type !== "paragraph") return
      const stripped = stripAlertMarker(first)
      if (!stripped) return

      const children = [...node.children] as BlockContent[]
      if (stripped.paragraph) children[firstIndex] = stripped.paragraph
      else children.splice(firstIndex, 1)

      parent.children[index] = {
        type: "blockquote",
        data: {
          hName: "aside",
          hProperties: {
            className: ["md-alert", `md-alert-${stripped.type}`],
            dataAlert: stripped.type,
          },
        },
        children,
      }
    })
  }
}
