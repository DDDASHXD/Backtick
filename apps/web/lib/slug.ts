export const slugify = (value: string) => {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
  return slug || "item"
}

export const isShareSlug = (value: string) =>
  /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(value) && value.length <= 80

export const normalizeEmail = (value: string) => value.trim().toLowerCase()

export const isEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

export const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export const safeNextPath = (value: unknown) => {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return null
  }
  const origin = "https://backtick.invalid"
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin || url.pathname.startsWith("//")) return null
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return null
  }
}
