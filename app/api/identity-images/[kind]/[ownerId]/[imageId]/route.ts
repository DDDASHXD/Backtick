import { oid } from "@/lib/db"
import { isIdentityImageKind } from "@/lib/identity-image-path"
import { loadIdentityImage } from "@/lib/server/identity-images"
import { imageResponse, readStoredImage } from "@/lib/server/image-storage"
import { getCurrentUser } from "@/lib/server/session"

const missing = () =>
  new Response(null, {
    status: 404,
    headers: { "cache-control": "private, no-store" },
  })

export const GET = async (
  _request: Request,
  {
    params,
  }: { params: Promise<{ kind: string; ownerId: string; imageId: string }> },
) => {
  const { kind, ownerId, imageId } = await params
  const owner = oid(ownerId)
  const id = oid(imageId)
  if (!owner || !id || !isIdentityImageKind(kind)) return missing()
  const user = await getCurrentUser()
  if (!user) return missing()
  const image = await loadIdentityImage(user, kind, owner, id)
  if (!image) return missing()
  try {
    return imageResponse(
      await readStoredImage(id.toHexString(), image.location),
      image.contentType,
    )
  } catch {
    return missing()
  }
}
