export const wikiPattern = /(?<!\\)\[\[([^\[\]\r\n]+?)\]\](?!\()/g
export function wikiTarget(raw: string) {
  const match = /^(.+)\|([a-f0-9]{24})$/.exec(raw)
  return { title: (match?.[1] ?? raw).trim(), id: match?.[2] }
}
export function wikiText(title: string, id: string) {
  return (
    "[[" +
    (title.replace(/[\[\]\r\n]/g, " ").trim() || "Untitled") +
    "|" +
    id +
    "]]"
  )
}
export function linkAddress(raw: string) {
  const text = raw.trim().replace(/^<(.+)>$/, "$1")
  const href = /^www\./i.test(text)
    ? "https://" + text
    : /^[^@\s/:]+@[^@\s/]+$/.test(text)
      ? "mailto:" + text
      : text
  try {
    if (
      href &&
      ["http:", "https:", "mailto:", "tel:"].includes(
        new URL(href, "https://relative.invalid").protocol,
      )
    )
      return href
  } catch {}
  return null
}
