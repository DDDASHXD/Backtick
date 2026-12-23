const uploadPath = /^\/api\/uploads\/([0-9a-f]{24})$/i

export const httpOrigin = (value: string | undefined) => {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url.origin
  } catch {
    // Not a usable HTTP origin.
  }
}

export const uploadIdFromPath = (
  source: string | null | undefined,
  origin?: string,
) => {
  if (!source) return undefined
  const relative = source.match(uploadPath)
  if (relative) return relative[1].toLowerCase()
  if (!origin || !/^https?:\/\//i.test(source)) return undefined
  try {
    const url = new URL(source)
    if (
      url.origin === origin &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    ) {
      return url.pathname.match(uploadPath)?.[1]?.toLowerCase()
    }
  } catch {
    // An invalid URL isn't a Backtick upload.
  }
}

export const noteUploadPath = (id: string) => `/api/uploads/${id}`
