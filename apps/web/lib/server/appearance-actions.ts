"use server"

import { revalidatePath } from "next/cache"

import { prepareInstanceAppearanceUpdate } from "@/lib/appearance"
import { writeInstanceAppearance } from "@/lib/db"
import { getCurrentUser } from "@/lib/server/session"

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
