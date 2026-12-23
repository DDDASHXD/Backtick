import "server-only"

import { bytesPerMb, imageTooLargeMessage } from "@/lib/image-upload-limit"
import { ObjectId } from "mongodb"

import {
  memberships,
  readExperimentals,
  readImageUploadLimit,
  users,
  workspaces,
  type IdentityImageDoc,
  type UserDoc,
} from "@/lib/db"
import {
  identityImagePath,
  type IdentityImageKind,
} from "@/lib/identity-image-path"
import {
  imageWriter,
  parseImage,
  readImageForm,
  readStoredImage,
  removeStoredImage,
  selectImageWriteConfig,
  storeImage,
} from "@/lib/server/image-storage"

export const mayEditIdentityImage = async (
  viewer: UserDoc,
  kind: IdentityImageKind,
  ownerId: ObjectId,
) => {
  if (kind === "banner" && !(await readExperimentals()).workspaceBanner) return false
  if (kind === "account") return viewer._id.equals(ownerId)
  const member = await (
    await memberships()
  ).findOne({ workspaceId: ownerId, userId: viewer._id })
  return member?.role === "owner" || member?.role === "admin"
}

const workspaceImageField = (kind: "workspace" | "banner") =>
  kind === "banner" ? "banner" : "logo"

export const loadIdentityImage = async (
  viewer: UserDoc,
  kind: IdentityImageKind,
  ownerId: ObjectId,
  imageId: ObjectId,
) => {
  if (kind === "banner" && !(await readExperimentals()).workspaceBanner) return null
  const members = await memberships()
  if (kind !== "account") {
    const field = workspaceImageField(kind)
    if (!(await members.findOne({ workspaceId: ownerId, userId: viewer._id })))
      return null
    const workspace = await (
      await workspaces()
    ).findOne({ _id: ownerId, [`${field}.id`]: imageId })
    return workspace?.[field] ?? null
  }
  if (!viewer._id.equals(ownerId)) {
    const shared = await members.distinct("workspaceId", {
      userId: viewer._id,
    })
    if (
      !shared.length ||
      !(await members.findOne({
        userId: ownerId,
        workspaceId: { $in: shared },
      }))
    )
      return null
  }
  const user = await (
    await users()
  ).findOne({ _id: ownerId, "avatar.id": imageId, disabled: { $ne: true } })
  return user?.avatar ?? null
}

const loadCurrentImage = async (kind: IdentityImageKind, ownerId: ObjectId) =>
  kind === "account"
    ? (await (await users()).findOne({ _id: ownerId, disabled: { $ne: true } }))
        ?.avatar
    : (await (await workspaces()).findOne({ _id: ownerId }))?.[workspaceImageField(kind)]

const setCurrentImage = async (
  kind: IdentityImageKind,
  ownerId: ObjectId,
  previous: IdentityImageDoc | undefined,
  next: IdentityImageDoc | undefined,
) => {
  const expected = previous?.id ?? { $exists: false }
  if (kind === "account") {
    const result = await (
      await users()
    ).updateOne(
      { _id: ownerId, disabled: { $ne: true }, "avatar.id": expected },
      next ? { $set: { avatar: next } } : { $unset: { avatar: "" } },
    )
    return result.matchedCount > 0
  }
  const field = workspaceImageField(kind)
  const result = await (
    await workspaces()
  ).updateOne(
    { _id: ownerId, [`${field}.id`]: expected },
    next ? { $set: { [field]: next } } : { $unset: { [field]: "" } },
  )
  return result.matchedCount > 0
}

export const discardIdentityImage = async (
  previous: IdentityImageDoc | undefined,
) => {
  if (previous)
    await removeStoredImage(previous.id.toHexString(), previous.location).catch(
      () => undefined,
    )
}

const fail = (status: number, error: string) => ({
  ok: false as const,
  status,
  error,
})

export const updateIdentityImage = async (
  viewer: UserDoc,
  kind: IdentityImageKind,
  ownerId: ObjectId,
  request: Request,
) => {
  if (!(await mayEditIdentityImage(viewer, kind, ownerId)))
    return fail(403, "You cannot change this image.")
  const limitMb = await readImageUploadLimit()
  const { form, status, error } = await readImageForm(request, limitMb)
  if (!form) return fail(status, error)
  const previous = await loadCurrentImage(kind, ownerId)
  const conflict = () => fail(409, "The image changed. Reload and try again.")
  if (form.get("remove") === "true") {
    if (!previous) return { ok: true as const, url: null }
    if (!(await setCurrentImage(kind, ownerId, previous, undefined)))
      return conflict()
    await discardIdentityImage(previous)
    return { ok: true as const, url: null }
  }
  const crop = form.get("crop")
  const currentId = form.get("currentId")
  let image
  if (currentId && crop) {
    if (!previous || previous.id.toHexString() !== currentId) return conflict()
    image = {
      bytes: Buffer.from(await readStoredImage(currentId, previous.location)),
      contentType: previous.contentType,
    }
  } else {
    const parsed = await parseImage(form.get("file"), limitMb)
    if (!parsed.image) return fail(parsed.status ?? 400, parsed.error)
    image = parsed.image
  }
  if (crop !== null) {
    if (typeof crop !== "string") return fail(400, "Invalid crop.")
    const { cropIdentityImage } = await import("./crop-identity-image")
    try {
      image = await cropIdentityImage(image, crop, kind === "banner")
    } catch {
      return fail(400, "Could not crop this image. Try a smaller image or another selection.")
    }
    if (image.bytes.length > limitMb * bytesPerMb)
      return fail(413, imageTooLargeMessage(limitMb))
  }
  const config = await selectImageWriteConfig()
  if (!config)
    return fail(
      409,
      "An instance admin must enable S3 before you can upload an image.",
    )
  const id = new ObjectId()
  const writer = imageWriter(config, id.toHexString())
  const changed = await storeImage(writer, image, async (location) => {
    if (!location || !(await mayEditIdentityImage(viewer, kind, ownerId)))
      return null
    const next = { id, contentType: image.contentType, location }
    try {
      return (await setCurrentImage(kind, ownerId, previous, next))
        ? next
        : null
    } catch (error) {
      // The write may have reached MongoDB even if its response didn't reach us.
      if ((await loadCurrentImage(kind, ownerId))?.id.equals(id)) return next
      throw error
    }
  })
  if (!changed) return conflict()
  await discardIdentityImage(previous)
  return {
    ok: true as const,
    url: identityImagePath(kind, ownerId.toHexString(), id.toHexString()),
  }
}
