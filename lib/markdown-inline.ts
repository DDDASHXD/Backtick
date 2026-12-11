import type { PhrasingContent, Root, Text } from "mdast"
import { visit } from "unist-util-visit"

const skippedParents = new Set([
  "code",
  "inlineCode",
  "link",
  "linkReference",
  "definition",
  "image",
  "imageReference",
])

type MarkerKind = "mark" | "sup" | "sub"

type MarkerMatch = {
  kind: MarkerKind
  start: number
  end: number
  content: string
}

const MARKERS: { kind: MarkerKind; pattern: RegExp }[] = [
  { kind: "mark", pattern: /==([^=\n]+?)==/g },
  { kind: "sup", pattern: /\^([^\s^]+?)\^/g },
  // Single tildes only; GFM strikethrough uses ~~.
  { kind: "sub", pattern: /(?<!~)~([^~\s]+?)~(?!~)/g },
]

const tagFor = (kind: MarkerKind) => kind

const findMarkers = (value: string): MarkerMatch[] => {
  const matches: MarkerMatch[] = []
  for (const { kind, pattern } of MARKERS) {
    pattern.lastIndex = 0
    for (const match of value.matchAll(pattern)) {
      if (match.index === undefined || match[1] === undefined) continue
      matches.push({
        kind,
        start: match.index,
        end: match.index + match[0].length,
        content: match[1],
      })
    }
  }
  matches.sort((a, b) => a.start - b.start || b.end - a.end)
  const kept: MarkerMatch[] = []
  let cursor = 0
  for (const match of matches) {
    if (match.start < cursor) continue
    kept.push(match)
    cursor = match.end
  }
  return kept
}

const markerNode = (
  kind: MarkerKind,
  content: string,
): PhrasingContent => ({
  type: "emphasis",
  data: {
    hName: tagFor(kind),
    hProperties:
      kind === "mark" ? { className: ["md-highlight"] } : undefined,
  },
  children: [{ type: "text", value: content }],
})

export type InlineMarkupRange = {
  kind: MarkerKind
  from: number
  to: number
  innerFrom: number
  innerTo: number
}

/** Locate inline markup ranges inside a source slice (for the rich editor). */
export const findInlineMarkupRanges = (
  source: string,
  from = 0,
  to = source.length,
): InlineMarkupRange[] => {
  const slice = source.slice(from, to)
  const ranges: InlineMarkupRange[] = []
  for (const match of findMarkers(slice)) {
    ranges.push({
      kind: match.kind,
      from: from + match.start,
      to: from + match.end,
      innerFrom:
        from +
        match.start +
        (match.kind === "mark" ? 2 : 1),
      innerTo:
        from + match.end - (match.kind === "mark" ? 2 : 1),
    })
  }
  return ranges
}

/** Expand HackMD `==highlight==`, `^sup^`, and `~sub~` markers. */
export const remarkInlineMarkup = () => {
  return (tree: Root) => {
    visit(tree, "text", (node: Text, index, parent) => {
      if (
        !parent ||
        typeof index !== "number" ||
        skippedParents.has(parent.type)
      )
        return
      const markers = findMarkers(node.value)
      if (!markers.length) return

      const children: PhrasingContent[] = []
      let cursor = 0
      for (const marker of markers) {
        if (marker.start > cursor) {
          children.push({
            type: "text",
            value: node.value.slice(cursor, marker.start),
          })
        }
        children.push(markerNode(marker.kind, marker.content))
        cursor = marker.end
      }
      if (cursor < node.value.length) {
        children.push({ type: "text", value: node.value.slice(cursor) })
      }
      parent.children.splice(index, 1, ...children)
      return index + children.length
    })
  }
}
