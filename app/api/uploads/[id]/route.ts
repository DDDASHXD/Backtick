import { ObjectId } from "mongodb"
import { NextResponse } from "next/server"

import { uploads } from "@/lib/db"
import { imageResponse, readStoredImage } from "@/lib/server/image-storage"
import { canReadUpload } from "@/lib/server/note-surfaces"
import { getCurrentUser } from "@/lib/server/session"

const missing = () => NextResponse.json({ error: "Not found." }, {
  status: 404,
  headers: { "cache-control": "private, no-store" },
})

export const GET = async (
  request: Request,
  context: { params: Promise<{ id: string }> }
) => {
  const { id } = await context.params
  if (!ObjectId.isValid(id)) {
    return missing()
  }
  const file = await (await uploads()).findOne({ _id: new ObjectId(id) })
  if (!file || !(await canReadUpload(file, new URL(request.url).searchParams, await getCurrentUser()))) {
    return missing()
  }
  try {
    return imageResponse(await readStoredImage(file._id.toHexString(), file.location), file.contentType)
  } catch {
    return missing()
  }
}
