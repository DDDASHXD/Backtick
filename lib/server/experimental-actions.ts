"use server"

import { revalidatePath } from "next/cache"
import { writeExperimental } from "@/lib/db"
import { defaultExperimentals, type Experimentals } from "@/lib/experimentals"
import { getCurrentUser } from "@/lib/server/session"

export async function setExperimental(feature: keyof Experimentals, enabled: boolean) {
  if ((await getCurrentUser())?.role !== "admin") return "Admin access is required."
  if (typeof feature !== "string" || !Object.hasOwn(defaultExperimentals, feature) || typeof enabled !== "boolean")
    return "Invalid feature setting."

  await writeExperimental(feature, enabled)
  revalidatePath("/", "layout")
  return null
}
