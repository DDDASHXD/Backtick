import type { Element, ElementContent, Root as HastRoot, Text } from "hast"
import type { PhrasingContent, Root } from "mdast"
import { visit } from "unist-util-visit"

import { headingSlug } from "@/lib/reader-markdown"

const TOC_MARKER = /^\s*\[toc\]\s*$/i

export type TocMarkerRange = { from: number; to: number }

export type TocHeadingRange = {
  from: number
  label: string
  level: number
}

/** Standalone `[toc]` lines for the rich CodeMirror preview. */
export const findTocMarkerRanges = (source: string): TocMarkerRange[] => {
  const ranges: TocMarkerRange[] = []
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

    if (TOC_MARKER.test(line)) {
      ranges.push({ from: lineStart, to: lineEnd })
    }
    offset = nextOffset
  }

  return ranges
}

/** ATX headings used to populate a rich-editor table of contents. */
export const findTocHeadingRanges = (source: string): TocHeadingRange[] => {
  const headings: TocHeadingRange[] = []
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

    const match = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line)
    if (match?.[1] && match[2]) {
      const label = match[2].replace(/\\([\\`*_{}[\]()#+\-.!|])/g, "$1").trim()
      if (label && !TOC_MARKER.test(label)) {
        headings.push({
          from: lineStart,
          label,
          level: match[1].length,
        })
      }
    }
    offset = nextOffset
  }

  return headings
}

const phrasingText = (nodes: PhrasingContent[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text" || node.type === "inlineCode") return node.value
      if (node.type === "image" || node.type === "imageReference")
        return node.alt ?? ""
      if ("children" in node && Array.isArray(node.children))
        return phrasingText(node.children as PhrasingContent[])
      return ""
    })
    .join("")

const text = (value: string): Text => ({ type: "text", value })

const element = (
  tagName: string,
  properties: Element["properties"],
  children: ElementContent[],
): Element => ({ type: "element", tagName, properties, children })

const headingText = (node: ElementContent): string => {
  if (node.type === "text") return node.value
  if (node.type !== "element") return ""
  if (node.tagName === "img") return String(node.properties.alt ?? "")
  if (node.tagName === "sup" || node.tagName === "br") return ""
  // Ignore heading permalinks added by the reader outline.
  if (
    node.tagName === "a" &&
    node.children.length === 1 &&
    node.children[0]?.type === "text" &&
    node.children[0].value === "#"
  )
    return ""
  return node.children.map(headingText).join("")
}

/** Replace standalone `[toc]` paragraphs with an empty nav placeholder. */
export const remarkTableOfContents = () => {
  return (tree: Root) => {
    visit(tree, "paragraph", (node, index, parent) => {
      if (!parent || typeof index !== "number") return
      if (parent.type === "listItem" || parent.type === "blockquote") return
      if (!TOC_MARKER.test(phrasingText(node.children))) return
      parent.children[index] = {
        type: "paragraph",
        data: {
          hName: "nav",
          hProperties: {
            className: ["md-toc"],
            ariaLabel: "Table of contents",
            dataMdToc: "true",
          },
        },
        children: [],
      }
    })
  }
}

type TocHeading = { id: string; label: string; level: number }

/** Fill `[toc]` placeholders after headings have (or receive) stable IDs. */
export const rehypeTableOfContents = () => (tree: HastRoot) => {
  const placeholders: Element[] = []
  const headings: TocHeading[] = []
  const ids = new Set<string>()
  const suffixes = new Map<string, number>()

  const walkPlaceholders = (parent: HastRoot | Element) => {
    for (const child of parent.children) {
      if (child.type !== "element") continue
      if (
        child.tagName === "nav" &&
        (child.properties.dataMdToc === "true" ||
          child.properties.dataMdToc === true)
      ) {
        placeholders.push(child)
        continue
      }
      if (child.tagName !== "pre") walkPlaceholders(child)
    }
  }
  walkPlaceholders(tree)
  if (!placeholders.length) return

  const walkHeadings = (parent: HastRoot | Element) => {
    for (const child of parent.children) {
      if (child.type !== "element") continue
      if (child.tagName === "pre" || child.properties.dataFootnotes) continue
      walkHeadings(child)
      if (!/^h[1-6]$/.test(child.tagName)) continue
      const label = headingText(child).trim()
      if (!label) continue
      let id =
        typeof child.properties.id === "string" ? child.properties.id : ""
      if (!id) {
        const base = headingSlug(label)
        let slug = base
        let suffix = suffixes.get(base) ?? 1
        while (ids.has(slug) || ids.has(`backtick-heading-${slug}`)) {
          slug = `${base}-${suffix++}`
        }
        suffixes.set(base, suffix)
        id = `backtick-heading-${slug}`
        child.properties.id = id
      }
      ids.add(id)
      headings.push({
        id,
        label,
        level: Number(child.tagName.slice(1)),
      })
    }
  }
  walkHeadings(tree)

  for (const placeholder of placeholders) {
    if (!headings.length) {
      placeholder.children = []
      continue
    }
    const base = headings.reduce(
      (minimum, { level }) => Math.min(minimum, level),
      6,
    )
    placeholder.children = [
      element(
        "ul",
        { className: ["md-toc-list"] },
        headings.map(({ id, label, level }) =>
          element(
            "li",
            {
              className: ["md-toc-item"],
              style: `padding-inline-start: ${(level - base) * 0.75}rem`,
            },
            [
              element(
                "a",
                {
                  href: `#${encodeURIComponent(id)}`,
                  className: ["md-toc-link"],
                },
                [text(label)],
              ),
            ],
          ),
        ),
      ),
    ]
  }
}
