import { commonmarkLanguage } from "@codemirror/lang-markdown"

import { markdownBody } from "./markdown-frontmatter"

export const untitledNoteTitle = "Untitled"

export const normalizeNoteTitle = (title: string) =>
  title.trim().slice(0, 200) || untitledNoteTitle

export const noteTitleFromMarkdown = (content: string) => {
  const body = markdownBody(content)
  const start = body === content
    ? body.replace(/^\uFEFF/, "")
    : body.replace(/^(?:[ \t]*(?:\r\n|[\n\r]))+/, "")
  const [firstLine, secondLine = ""] = start.split(/\r\n?|\n/, 2)
  if (!firstLine.trim()) return untitledNoteTitle

  // Only an opening ATX heading or a Setext heading on the first two lines can count.
  const heading = commonmarkLanguage.parser.parse(`${firstLine}\n${secondLine}`).topNode.firstChild
  if (!heading || heading.from >= firstLine.length) return untitledNoteTitle

  if (heading.name.startsWith("ATXHeading")) {
    const [opening, closing] = heading.getChildren("HeaderMark")
    if (opening) return normalizeNoteTitle(firstLine.slice(opening.to, closing?.from))
  }
  if (heading.name.startsWith("SetextHeading")) {
    return normalizeNoteTitle(firstLine)
  }
  return untitledNoteTitle
}
