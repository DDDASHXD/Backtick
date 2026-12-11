/** Detect spreadsheet-style clipboard text and turn it into a Markdown table. */

const escapeCell = (value: string) =>
  value.replace(/\|/g, "\\|").replace(/\n/g, " ")

const rowsFromTsv = (text: string): string[][] | undefined => {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n")
  const lines = normalized.replace(/\n+$/, "").split("\n")
  if (lines.length < 2) return
  if (!lines.some((line) => line.includes("\t"))) return
  const rows = lines.map((line) => line.split("\t").map((cell) => cell.trim()))
  const width = Math.max(...rows.map((row) => row.length))
  if (width < 2) return
  return rows.map((row) => {
    while (row.length < width) row.push("")
    return row
  })
}

const rowsFromHtml = (html: string): string[][] | undefined => {
  const table = /<table[\s\S]*?<\/table>/i.exec(html)?.[0]
  if (!table) return
  const rows: string[][] = []
  for (const rowHtml of table.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [
      ...(rowHtml.match(/<t[hd][\s\S]*?<\/t[hd]>/gi) ?? []),
    ].map((cell) =>
      escapeCell(
        cell
          .replace(/<br\s*\/?>/gi, " ")
          .replace(/<[^>]+>/g, "")
          .replace(/&nbsp;/gi, " ")
          .replace(/&amp;/gi, "&")
          .replace(/&lt;/gi, "<")
          .replace(/&gt;/gi, ">")
          .replace(/&quot;/gi, '"')
          .replace(/&#39;/gi, "'")
          .trim(),
      ),
    )
    if (cells.length) rows.push(cells)
  }
  if (rows.length < 2) return
  const width = Math.max(...rows.map((row) => row.length))
  if (width < 2) return
  return rows.map((row) => {
    while (row.length < width) row.push("")
    return row.map(escapeCell)
  })
}

export const markdownTableFromRows = (rows: string[][]): string => {
  const header = rows[0] ?? []
  const body = rows.slice(1)
  const line = (cells: string[]) => `| ${cells.map(escapeCell).join(" | ")} |`
  return [
    line(header),
    `| ${header.map(() => "---").join(" | ")} |`,
    ...body.map(line),
  ].join("\n")
}

export const tableMarkdownFromClipboard = ({
  text,
  html,
}: {
  text?: string | null
  html?: string | null
}): string | undefined => {
  const fromHtml = html ? rowsFromHtml(html) : undefined
  if (fromHtml) return markdownTableFromRows(fromHtml)
  const fromText = text ? rowsFromTsv(text) : undefined
  if (fromText) return markdownTableFromRows(fromText)
}
