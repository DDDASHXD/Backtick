import type {
  List,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
} from "mdast"
import { visit } from "unist-util-visit"

import {
  formatOrderedMarker,
  orderedMarkerKind,
  orderedMarkerValue,
  type OrderedMarkerKind,
} from "@/lib/markdown-ordered-lists"

type AlphaMatch = {
  kind: Exclude<OrderedMarkerKind, "decimal">
  token: string
  marker: string
  gap: string
  rest: PhrasingContent[]
  start: number
}

const alphaPrefix = /^([A-Za-z])([.)])(\s+)([\s\S]*)$/

const phrasingLines = (children: PhrasingContent[]): PhrasingContent[][] => {
  const lines: PhrasingContent[][] = [[]]
  const push = (child: PhrasingContent) => {
    lines[lines.length - 1]!.push(child)
  }
  const breakLine = () => {
    if (lines[lines.length - 1]!.length) lines.push([])
  }

  for (const child of children) {
    if (child.type === "break") {
      breakLine()
      continue
    }
    if (child.type === "text" && child.value.includes("\n")) {
      const parts = child.value.split("\n")
      for (let index = 0; index < parts.length; index++) {
        if (index > 0) breakLine()
        const value = parts[index]!
        if (value) push({ type: "text", value })
      }
      continue
    }
    push(child)
  }
  return lines.filter((line) => line.length > 0)
}

const matchAlphaLine = (children: PhrasingContent[]): AlphaMatch | null => {
  if (children.length === 0) return null
  const first = children[0]
  if (!first || first.type !== "text") return null
  const match = alphaPrefix.exec(first.value)
  if (!match) return null
  const kind = orderedMarkerKind(match[1])
  if (kind !== "lower-alpha" && kind !== "upper-alpha") return null

  const remainder = match[4]
  const rest: PhrasingContent[] = []
  if (remainder) rest.push({ type: "text", value: remainder })
  rest.push(...children.slice(1))

  return {
    kind,
    token: match[1],
    marker: match[2],
    gap: match[3],
    rest,
    start: orderedMarkerValue(match[1], kind),
  }
}

const matchAlphaParagraph = (node: RootContent): AlphaMatch[] | null => {
  if (node.type !== "paragraph") return null
  const lines = phrasingLines(node.children)
  if (lines.length === 0) return null
  const matches = lines.map(matchAlphaLine)
  if (matches.some((item) => !item)) return null
  const items = matches as AlphaMatch[]
  const kind = items[0]!.kind
  if (items.some((item) => item.kind !== kind)) return null
  return items
}

const toListItem = (match: AlphaMatch): ListItem => ({
  type: "listItem",
  spread: false,
  children: [
    {
      type: "paragraph",
      children: match.rest.length
        ? match.rest
        : [{ type: "text", value: "" }],
    },
  ],
})

const toAlphaList = (items: AlphaMatch[]): List => {
  const first = items[0]!
  return {
    type: "list",
    ordered: true,
    start: first.start,
    spread: false,
    children: items.map(toListItem),
    data: {
      hProperties: {
        type: first.kind === "upper-alpha" ? "A" : "a",
        className: ["md-alpha-list"],
      },
    },
  }
}

const replaceAlphaRuns = (children: RootContent[]) => {
  const next: RootContent[] = []
  for (let index = 0; index < children.length; ) {
    const match = matchAlphaParagraph(children[index]!)
    if (!match) {
      next.push(children[index]!)
      index += 1
      continue
    }

    const run = [...match]
    let cursor = index + 1
    while (cursor < children.length) {
      const following = matchAlphaParagraph(children[cursor]!)
      if (!following || following[0]!.kind !== run[0]!.kind) break
      run.push(...following)
      cursor += 1
    }
    next.push(toAlphaList(run))
    index = cursor
  }
  return next
}

/** Turn consecutive `a.` / `A.` lines into ordered lists with letter markers. */
export const remarkAlphabeticalLists = () => {
  return (tree: Root) => {
    const rewrite = (parent: { children: RootContent[] }) => {
      parent.children = replaceAlphaRuns(parent.children)
    }

    rewrite(tree)
    visit(tree, (node) => {
      if (
        (node.type === "blockquote" ||
          node.type === "listItem" ||
          node.type === "footnoteDefinition") &&
        "children" in node
      ) {
        rewrite(node as { children: RootContent[] })
      }
    })
  }
}

export const alphabeticalListMarkdown = (items: string[]) =>
  items
    .map(
      (item, index) =>
        `${formatOrderedMarker(index + 1, "lower-alpha")}. ${item}`,
    )
    .join("\n")
