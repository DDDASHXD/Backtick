import { NextResponse } from "next/server"

import { oid } from "@/lib/db"
import { isIdentityImageKind } from "@/lib/identity-image-path"
import { updateIdentityImage } from "@/lib/server/identity-images"
import { getCurrentUser } from "@/lib/server/session"

export const PATCH = async (
  request: Request,
  { params }: { params: Promise<{ kind: string; ownerId: string }> },
) => {
  const { kind, ownerId } = await params
  const owner = oid(ownerId)
  if (!owner || !isIdentityImageKind(kind)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }
  const user = await getCurrentUser()
  if (!user)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 })
  try {
    const result = await updateIdentityImage(user, kind, owner, request)
    return result.ok
      ? NextResponse.json({ url: result.url })
      : NextResponse.json({ error: result.error }, { status: result.status })
  } catch {
    return NextResponse.json(
      {
        error:
          "Could not update the image. Try again or contact an instance admin.",
      },
      { status: 503 },
    )
  }
}
