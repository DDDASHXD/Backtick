import type {
  Blockquote,
  Paragraph,
  PhrasingContent,
  Root,
  Text,
} from "mdast"
import type { TextDirective } from "mdast-util-directive"
import { visit } from "unist-util-visit"

export const TIME_MARKER = /^\[time=(.+?)\]\s*$/i

const flattenPhrasing = (nodes: PhrasingContent[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text") return node.value
      if (node.type === "inlineCode") return node.value
      // remark-directive turns `8:23` into a textDirective named `23`.
      if (node.type === "textDirective") {
        const directive = node as TextDirective
        const values = flattenPhrasing(directive.children as PhrasingContent[])
        return values
          ? `:${directive.name}[${values}]`
          : `:${directive.name}`
      }
      if ("children" in node && Array.isArray(node.children))
        return flattenPhrasing(node.children as PhrasingContent[])
      return ""
    })
    .join("")

const timeFromParagraph = (paragraph: Paragraph): string | undefined => {
  const match = TIME_MARKER.exec(flattenPhrasing(paragraph.children).trim())
  return match?.[1]?.trim() || undefined
}

export type TimeQuoteRange = {
  from: number
  to: number
  stamp: string
}

const TIME_LINE = /^>[ \t]*\[time=(.+?)\][ \t]*$/i

/** Parse a Blockquote's source as a HackMD timed quote. */
export const parseTimeBlockquote = (source: string): string | undefined => {
  const lines = source.replace(/\n$/, "").split("\n")
  if (lines.length !== 1) return
  const match = TIME_LINE.exec(lines[0] ?? "")
  return match?.[1]?.trim() || undefined
}

/** Line-based timed-quote ranges for the rich CodeMirror preview. */
export const findTimeQuoteRanges = (source: string): TimeQuoteRange[] => {
  const ranges: TimeQuoteRange[] = []
  const lines = source.split(/\n/)
  let offset = 0
  let fence: string | undefined

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? ""
    const lineStart = offset
    const lineEnd = offset + line.length
    const nextOffset = lineEnd + (index < lines.length - 1 ? 1 : 0)

    const fenceOpen = /^(`{3,}|~{3,})/.exec(line)
    if (fence) {
      if (line.startsWith(fence)) fence = undefined
      offset = nextOffset
      continue
    }
    if (fenceOpen) {
      fence = fenceOpen[1]
      offset = nextOffset
      continue
    }

    const match = TIME_LINE.exec(line)
    if (match?.[1]?.trim()) {
      ranges.push({
        from: lineStart,
        to: lineEnd,
        stamp: match[1].trim(),
      })
    }
    offset = nextOffset
  }

  return ranges
}

/** Format the current time the way HackMD inserts it into notes. */
export const formatEditingTime = (date = new Date()) =>
  date.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

export const editingTimeMarkdown = (date = new Date()) =>
  `> [time=${formatEditingTime(date)}]`

/** Render HackMD `> [time=…]` quote timestamps. */
export const remarkTimeQuotes = () => {
  return (tree: Root) => {
    visit(tree, "blockquote", (node: Blockquote) => {
      if (node.children.length !== 1) return
      const only = node.children[0]
      if (only?.type !== "paragraph") return
      const stamp = timeFromParagraph(only)
      if (!stamp) return

      node.data = {
        ...(node.data ?? {}),
        hProperties: {
          className: ["md-time"],
        },
      }
      const label: Text = { type: "text", value: stamp }
      only.children = [
        {
          type: "emphasis",
          data: {
            hName: "time",
            hProperties: { className: ["md-time-stamp"] },
          },
          children: [label],
        },
      ]
    })
  }
}
