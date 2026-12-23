import { noteUploadPath, uploadIdFromPath } from "@/lib/upload-path"

export const withReaderAssetQuery = (source: string, assetQuery?: string, origin?: string) => {
  const id = uploadIdFromPath(source, origin)
  if (!id) return source
  const path = noteUploadPath(id)
  return assetQuery ? `${path}?${assetQuery}` : path
}

export const readerCoverSource = (
  source: string | null | undefined,
  assetQuery: string,
  origin?: string,
) => {
  if (!source) return undefined
  if (uploadIdFromPath(source, origin)) return withReaderAssetQuery(source, assetQuery, origin)
  try {
    const url = new URL(source)
    if (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    ) {
      return url.href
    }
  } catch {
    // Neither an internal upload nor an absolute image URL.
  }
}
