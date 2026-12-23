const openingFence = /^\uFEFF?---[ \t]*(?:\r\n|[\n\r])/
const closingFence = /(?:^|\r\n|[\n\r])---[ \t]*(?:\r\n|[\n\r]|$)/

const frontmatterEnd = (source: string) => {
  const opening = openingFence.exec(source)
  if (!opening) return 0

  const start = opening[0].length
  const closing = closingFence.exec(source.slice(start))
  return closing ? start + closing.index + closing[0].length : 0
}

export const markdownBody = (source: string) => source.slice(frontmatterEnd(source))

export const maskMarkdownFrontmatter = (source: string) => {
  const end = frontmatterEnd(source)
  if (!end) return source

  // Keep original line numbers and UTF-16 offsets for split scroll and task toggles.
  const bom = source.startsWith("\uFEFF") ? 1 : 0
  return source.slice(0, bom) + source.slice(bom, end).replace(/[^\r\n]/g, " ") + source.slice(end)
}
