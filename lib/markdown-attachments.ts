import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import { unified } from "unified"

import { markdownBody } from "@/lib/markdown-frontmatter"
import { uploadIdFromPath } from "@/lib/upload-path"

export { uploadIdFromPath } from "@/lib/upload-path"

const parser = unified().use(remarkParse).use(remarkGfm)

export const markdownAttachmentIds = (source: string, origin?: string) => {
  const ids = new Set<string>()
  if (!/uploads|&/i.test(source)) return ids
  const definitions = new Map<string, string>()
  const references = new Set<string>()
  const stack = [...parser.parse(markdownBody(source)).children]
  while (stack.length) {
    const node = stack.pop()!
    if ("children" in node) stack.push(...node.children as typeof stack)
    if (node.type === "image") {
      const id = uploadIdFromPath(node.url, origin)
      if (id) ids.add(id)
    } else if (node.type === "imageReference") {
      references.add(node.identifier)
    } else if (node.type === "definition") {
      // The reverse traversal leaves the first definition for each identifier.
      definitions.set(node.identifier, node.url)
    }
  }
  for (const reference of references) {
    const id = uploadIdFromPath(definitions.get(reference), origin)
    if (id) ids.add(id)
  }
  return ids
}
