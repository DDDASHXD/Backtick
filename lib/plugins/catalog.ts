import { isDeepStrictEqual } from "node:util"
import { z } from "zod"
import { manifest } from "./manifest"
import { check, request, unpack } from "./packages"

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

export async function readCatalog(url: string) {
  const slug = repository.parse(url).slice("https://github.com/".length)
  const data = await request(
    `https://raw.githubusercontent.com/${slug}/HEAD/plugins.json`,
  )
  return catalogue.parse(JSON.parse(data.toString()))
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
