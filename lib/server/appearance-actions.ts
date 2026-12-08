"use server"

import { revalidatePath } from "next/cache"

import {
  prepareInstanceAppearanceUpdate,
  preparePersonalAppearanceUpdate,
} from "@/lib/appearance"
import { users, writeInstanceAppearance } from "@/lib/db"
import { getCurrentUser } from "@/lib/server/session"

export const savePersonalAppearance = async (preference: unknown) => {
  const user = await getCurrentUser()
  const update = preparePersonalAppearanceUpdate(Boolean(user), preference)
  if (!update.ok) return update
  if (!user) return { ok: false as const, error: "Sign in first." }

  const result = await (
    await users()
  ).updateOne(
    { _id: user._id, disabled: { $ne: true } },
    update.mode
      ? { $set: { themeMode: update.mode } }
      : { $unset: { themeMode: "" } }
  )
  if (!result.matchedCount)
    return { ok: false as const, error: "Sign in first." }
  revalidatePath("/", "layout")
  return update
}

export const saveInstanceAppearance = async (
  defaultMode: unknown,
  brandColor: unknown
) => {
  const user = await getCurrentUser()
  const update = prepareInstanceAppearanceUpdate(
    user?.role,
    defaultMode,
    brandColor
  )
  if (!update.ok) return update
  await writeInstanceAppearance(update.appearance)
  revalidatePath("/", "layout")
  return update
}
