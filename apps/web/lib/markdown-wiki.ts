import type { Root, PhrasingContent } from "mdast"
import { visit, SKIP } from "unist-util-visit"
import { wikiPattern, wikiTarget } from "./note-links"

export function remarkWiki() {
  return (tree: Root) => {
    visit(tree, (node, index, parent) => {
      if (
        [
          "link",
          "linkReference",
          "image",
          "inlineCode",
          "code",
          "html",
        ].includes(node.type)
      )
        return SKIP
      if (node.type !== "text" || index === undefined || !parent) return
      const parts: PhrasingContent[] = []
      let last = 0
      for (const match of node.value.matchAll(wikiPattern)) {
        const { title } = wikiTarget(match[1])
        if (!title) continue
        if (match.index > last)
          parts.push({
            type: "text",
            value: node.value.slice(last, match.index),
          })
        parts.push({
          type: "link",
          url: "#backtick-note-" + encodeURIComponent(match[1]),
          children: [{ type: "text", value: title }],
        })
        last = match.index + match[0].length
      }
      if (!last) return
      if (last < node.value.length)
        parts.push({ type: "text", value: node.value.slice(last) })
      parent.children.splice(index, 1, ...parts)
      return index + parts.length
    })
  }
}
