import "server-only"

import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"

import { uploadDir } from "@/lib/upload-dir"
import {
  readInstanceStorage,
  readInstanceStorageForDestination,
  uploads,
  type UploadDoc,
} from "@/lib/db"
import {
  bytesPerMb,
  defaultImageUploadMb,
  imageFormOverheadBytes,
  imageTooLargeMessage,
} from "@/lib/image-upload-limit"
import { s3Objects } from "@/lib/server/s3-client"
import {
  decryptS3Credentials,
  readEnvironmentS3,
  s3LocationId,
  toSavedS3ClientConfig,
  type S3Config,
  type SavedS3Connection,
} from "@/lib/server/s3-config"

export type ImageLocation = { backend: "s3"; destination: string }

const savedConfig = (saved: SavedS3Connection) =>
  toSavedS3ClientConfig(saved, decryptS3Credentials(saved.encryptedCredentials))

export const selectImageWriteConfig = async () => {
  const environment = readEnvironmentS3()
  if (environment) return environment.enabled ? environment.config : null
  const saved = await readInstanceStorage()
  return saved?.enabled ? savedConfig(saved) : null
}

export const imageUploadsEnabled = async () => {
  try {
    return Boolean(await selectImageWriteConfig())
  } catch {
    return false
  }
}

const readConfigForLocation = async (location: ImageLocation) => {
  try {
    const config = readEnvironmentS3()?.config
    if (config && s3LocationId(config) === location.destination) return config
  } catch {
    // An invalid override must not make saved or removed connections unreadable.
  }
  const saved = await readInstanceStorageForDestination(location.destination)
  if (saved) return savedConfig(saved)
  throw new Error("No S3 connection matches this image's destination.")
}

const diskPath = (id: string) => path.join(uploadDir(), id)
const keyForImage = (id: string) => `whackmd/images/${id}`

export const imageWriter = (config: S3Config | null, id: string) => {
  if (config) {
    const key = keyForImage(id)
    const objects = s3Objects(config)
    return {
      location: {
        backend: "s3",
        destination: s3LocationId(config),
      } satisfies ImageLocation,
      write: (bytes: Buffer, contentType: string) =>
        objects.write(key, bytes, contentType),
      remove: () => objects.remove(key),
      close: objects.close,
    }
  }
  return {
    location: undefined,
    write: async (bytes: Buffer) => {
      await mkdir(uploadDir(), { recursive: true })
      await writeFile(diskPath(id), bytes)
    },
    remove: () => rm(diskPath(id), { force: true }),
    close: () => {},
  }
}

export const readStoredImage = async (id: string, location?: ImageLocation) => {
  if (!location) return readFile(diskPath(id))
  const objects = s3Objects(await readConfigForLocation(location))
  try {
    return await objects.read(keyForImage(id))
  } finally {
    objects.close()
  }
}

export const removeStoredImage = async (
  id: string,
  location: ImageLocation,
) => {
  const writer = imageWriter(await readConfigForLocation(location), id)
  try {
    await writer.remove()
  } finally {
    writer.close()
  }
}

export type ParsedImage = { bytes: Buffer; contentType: string }

const headerMatches = (bytes: Buffer, type: string) => {
  switch (type) {
    case "image/png":
      return (
        bytes.length >= 24 &&
        bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
        bytes.toString("ascii", 12, 16) === "IHDR"
      )
    case "image/jpeg":
      return (
        bytes.length >= 4 &&
        bytes[0] === 255 &&
        bytes[1] === 216 &&
        bytes[2] === 255
      )
    case "image/gif":
      return (
        bytes.length >= 13 &&
        ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))
      )
    case "image/webp":
      return (
        bytes.length >= 16 &&
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP"
      )
    default:
      return false
  }
}

type ImageFormResult =
  | { form: FormData; status?: never; error?: never }
  | { form?: never; status: number; error: string }

export const readImageForm = async (request: Request, limitMb: number): Promise<ImageFormResult> => {
  const maxBytes = limitMb * bytesPerMb + imageFormOverheadBytes
  const tooLarge = () => ({ status: 413, error: imageTooLargeMessage(limitMb) })
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge()
  if (!request.body) return { status: 400, error: "Invalid image request." }

  let bytes = 0
  const body = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength
      if (bytes > maxBytes) controller.error(new Error("Image request exceeded its byte limit."))
      else controller.enqueue(chunk)
    },
  }))
  try {
    const form = await new Response(body, {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData()
    return { form }
  } catch {
    return bytes > maxBytes ? tooLarge() : { status: 400, error: "Invalid image request." }
  }
}

export const parseImage = async (file: unknown, limitMb = defaultImageUploadMb) => {
  if (!(file instanceof File)) return { error: "Choose an image." }
  if (file.size > limitMb * bytesPerMb)
    return { status: 413, error: imageTooLargeMessage(limitMb) }
  const bytes = Buffer.from(await file.arrayBuffer())
  // Some browser/OS combinations omit the MIME type for a dropped file.
  const contentType = (
    file.type && file.type !== "application/octet-stream"
      ? [file.type]
      : ["image/png", "image/jpeg", "image/gif", "image/webp"]
  ).find((type) => headerMatches(bytes, type))
  if (!contentType)
    return { error: "Use a valid PNG, JPEG, GIF, or WebP image." }
  return { image: { contentType, bytes } }
}

export const storeImage = async <T>(
  writer: ReturnType<typeof imageWriter>,
  image: ParsedImage,
  // A commit returns null if the caller confirmed that it didn't publish the image.
  // If the database outcome is unknown, it throws and leaves the object intact.
  commit: (location: ImageLocation | undefined) => Promise<T | null>,
) => {
  const abort = async () => {
    await writer.remove().catch(() => undefined)
  }
  try {
    try {
      await writer.write(image.bytes, image.contentType)
    } catch (error) {
      await abort()
      throw error
    }
    const result = await commit(writer.location)
    if (result === null) await abort()
    return result
  } finally {
    writer.close()
  }
}

export const movePublicationCoverToS3 = async (cover: UploadDoc) => {
  if (cover.location) return
  const config = await selectImageWriteConfig()
  if (!config) return

  const collection = await uploads()
  const id = cover._id.toHexString()
  const bytes = await readFile(diskPath(id))
  const writer = imageWriter(config, id)
  // Keep the original file for readers that already loaded its old metadata.
  const moved = await storeImage(writer, { bytes, contentType: cover.contentType }, async (location) => {
    if (!location) return null
    const result = await collection.updateOne(
      { _id: cover._id, location: { $exists: false } },
      { $set: { location } },
    )
    if (result.matchedCount) return true
    const current = await collection.findOne({ _id: cover._id })
    return current?.location?.destination === location.destination ? true : null
  })
  if (!moved) throw new Error("Could not update the publication cover's storage location.")
}

export const imageResponse = (bytes: Uint8Array, contentType: string) =>
  new Response(Uint8Array.from(bytes), {
    headers: {
      "content-type": contentType,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  })
