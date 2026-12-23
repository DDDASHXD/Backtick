export const noteLineHash = (line: number) => `L${line}`

export const lineFromHash = (hash: string) => {
  const match = /^#?L(\d+)$/i.exec(hash)
  if (!match) return null
  const line = Number(match[1])
  return Number.isInteger(line) && line > 0 ? line : null
}

export const noteLineUrl = (line: number, href = window.location.href) => {
  const url = new URL(href)
  url.hash = noteLineHash(line)
  return url.href
}
