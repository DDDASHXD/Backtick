"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"

import {
  readInstanceStorage,
  removeInstanceStorage,
  writeImageUploadLimit,
  writeInstanceStorage,
} from "@/lib/db"
import { isImageUploadLimit, maxImageUploadMb } from "@/lib/image-upload-limit"
import { testS3Connection } from "@/lib/server/s3-client"
import {
  decryptS3Credentials,
  encryptS3Credentials,
  environmentS3Configured,
  normalizeS3Destination,
  readEnvironmentS3,
  s3LocationId,
  toSavedS3ClientConfig,
  type S3Config,
  type SavedS3Config,
} from "@/lib/server/s3-config"
import { getCurrentUser } from "@/lib/server/session"

const errorResult = (error: string) => ({ ok: false as const, error })
const changed = () => errorResult("Storage settings changed. Reload and try again.")

export const saveImageUploadLimit = async (limitMb: unknown) => {
  if ((await getCurrentUser())?.role !== "admin")
    return errorResult("Instance admin access is required.")
  if (!isImageUploadLimit(limitMb))
    return errorResult(`Enter a whole number from 1 to ${maxImageUploadMb} MB.`)

  await writeImageUploadLimit(limitMb)
  revalidatePath("/", "layout")
  return { ok: true as const }
}

export const changeInstanceStorage = async (
  operation: "save" | "test" | "test-saved" | "enable" | "disable" | "remove",
  form: FormData,
) => {
  if ((await getCurrentUser())?.role !== "admin")
    return errorResult("Instance admin access is required.")
  if (
    !["save", "test", "test-saved", "enable", "disable", "remove"].includes(operation) ||
    !(form instanceof FormData)
  ) {
    return errorResult("Invalid storage action.")
  }
  const saved = await readInstanceStorage()
  const envManaged = environmentS3Configured()
  const testing = operation === "test" || operation === "test-saved"
  if (envManaged && !testing)
    return errorResult("Storage is managed by environment variables.")
  if (!envManaged && form.get("revision") !== (saved?.revision ?? null))
    return changed()

  if (operation === "disable" || operation === "remove") {
    if (!saved) return errorResult("No S3 destination is configured.")
    const updated =
      operation === "remove"
        ? await removeInstanceStorage(saved)
        : await writeInstanceStorage(
            { ...saved, enabled: false, revision: randomUUID() },
            saved,
          )
    if (!updated) return changed()
    revalidatePath("/admin/storage")
    return { ok: true as const }
  }

  let config: S3Config | null | undefined
  let update: SavedS3Config | undefined
  try {
    if (envManaged) {
      config = readEnvironmentS3()?.config
    } else if (operation === "test-saved" || operation === "enable") {
      if (!saved) return errorResult("No S3 destination is configured.")
      config = toSavedS3ClientConfig(
        saved,
        decryptS3Credentials(saved.encryptedCredentials),
      )
      if (operation === "enable")
        update = { ...saved, enabled: true, revision: randomUUID() }
    } else {
      const field = (name: string) => {
        const value = form.get(name)
        if (typeof value !== "string" || value.length > 4096)
          throw new Error("Invalid S3 settings.")
        return value.trim()
      }
      const destination = normalizeS3Destination({
        bucket: field("bucket"),
        region: field("region"),
        endpoint: field("endpoint"),
        pathStyle: form.get("pathStyle") === "on",
      })
      if (
        saved &&
        operation === "save" &&
        s3LocationId(saved) !== s3LocationId(destination)
      ) {
        return errorResult(
          "Remove this connection before setting up a different bucket or endpoint.",
        )
      }
      const accessKeyId = field("accessKeyId")
      const secretAccessKey = field("secretAccessKey")
      const sessionToken = field("sessionToken")
      if (
        (accessKeyId || secretAccessKey || sessionToken) &&
        !(accessKeyId && secretAccessKey)
      ) {
        return errorResult(
          "Enter both the access key ID and secret access key to replace credentials.",
        )
      }
      const credentials =
        accessKeyId && secretAccessKey
          ? {
              accessKeyId,
              secretAccessKey,
              sessionToken: sessionToken || undefined,
            }
          : saved && s3LocationId(saved) === s3LocationId(destination)
            ? decryptS3Credentials(saved.encryptedCredentials)
            : null
      if (!credentials)
        return errorResult("Enter the access key ID and secret access key.")
      config = toSavedS3ClientConfig(destination, credentials)
      if (operation === "save")
        update = {
          ...destination,
          encryptedCredentials: encryptS3Credentials(credentials),
          enabled: saved?.enabled ?? true,
          revision: randomUUID(),
        }
    }
  } catch (error) {
    return errorResult(
      error instanceof Error ? error.message : "Invalid S3 settings.",
    )
  }
  if (!config) return errorResult("No S3 destination is configured.")
  try {
    await testS3Connection(config)
  } catch {
    return errorResult(
      "Could not write, read, and delete a test object. Check the endpoint, region, credentials, and bucket permissions.",
    )
  }
  if (update) {
    try {
      if (!(await writeInstanceStorage(update, saved))) {
        return changed()
      }
    } catch {
      return errorResult("Could not save S3 settings. Reload and try again.")
    }
    revalidatePath("/admin/storage")
  }
  return { ok: true as const }
}
