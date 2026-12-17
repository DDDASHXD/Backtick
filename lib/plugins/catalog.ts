import { isDeepStrictEqual } from "node:util"
import { z } from "zod"
import { manifest } from "./manifest"
import { check, DownloadError, request, unpack } from "./packages"

export const repository = z
  .string()
  .regex(
    /^https:\/\/github\.com\/[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[\w-][\w.-]{0,99}$/,
    "Enter a GitHub repository URL",
  )
export const catalogue = z
  .array(
    z.object({
      repository,
      m: manifest,
      hash: z.string().regex(/^[a-f0-9]{64}$/),
      changes: z.string().max(2000).optional(),
      category: z.string().min(1).max(60),
    }),
  )
  .refine(
    (rows) => new Set(rows.map((r) => r.m.id)).size === rows.length,
    "Duplicate plugin ID",
  )

export async function readCatalog(url: string, download = request) {
  const slug = repository.parse(url).slice("https://github.com/".length)
  // Raw HEAD can stay stale for five minutes, even with a unique query string.
  const data = await download(
    `https://api.github.com/repos/${slug}/contents/plugins.json`,
    false,
    { Accept: "application/vnd.github.raw+json", "Cache-Control": "no-cache" },
  ).catch((error) => {
    // Shared servers can exhaust GitHub's unauthenticated API quota.
    if (!(error instanceof DownloadError) || ![403, 429].includes(error.status))
      throw error
    return download(`https://raw.githubusercontent.com/${slug}/HEAD/plugins.json`)
  })
  let parsed: unknown
  try {
    parsed = JSON.parse(data.toString())
  } catch {
    throw new Error("The catalog repository contains invalid JSON in plugins.json")
  }
  return catalogue.parse(parsed)
}

export async function downloadRelease(
  release: z.infer<typeof catalogue>[number],
  download = request,
) {
  const bytes = await download(
    `${release.repository}/releases/download/v${release.m.version}/plugin.zip`,
  )
  const pkg = unpack(bytes)
  check(
    pkg.hash === release.hash && isDeepStrictEqual(pkg.m, release.m),
    "Release mismatch",
  )
  return { bytes, ...pkg }
}
