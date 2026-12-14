"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"

import {
  readExperimentals,
  readInstanceGithub,
  removeInstanceGithub,
  writeInstanceGithub,
} from "@/lib/db"
import {
  encryptSecret,
  environmentGithubConfigured,
  type SavedGithubOAuth,
} from "@/lib/server/github-config"
import { getCurrentUser } from "@/lib/server/session"

const errorResult = (error: string) => ({ ok: false as const, error })
const changed = () => errorResult("GitHub settings changed. Reload and try again.")

export const changeInstanceGithub = async (
  operation: "save" | "remove",
  form: FormData,
) => {
  if ((await getCurrentUser())?.role !== "admin")
    return errorResult("Instance admin access is required.")
  if (!(await readExperimentals()).github) return errorResult("GitHub integration is disabled.")
  if (!["save", "remove"].includes(operation) || !(form instanceof FormData)) {
    return errorResult("Invalid GitHub settings action.")
  }
  if (environmentGithubConfigured())
    return errorResult("GitHub OAuth is managed by environment variables.")

  const saved = await readInstanceGithub()
  const revision = String(form.get("revision") ?? "") || null
  if (revision !== (saved?.revision ?? null)) return changed()

  if (operation === "remove") {
    if (!saved) return errorResult("No GitHub OAuth app is configured.")
    const updated = await removeInstanceGithub(saved)
    if (!updated) return changed()
    revalidatePath("/admin/github")
    return { ok: true as const }
  }

  const clientId = String(form.get("clientId") ?? "").trim()
  const clientSecret = String(form.get("clientSecret") ?? "").trim()
  if (!clientId) return errorResult("Enter the GitHub OAuth App client ID.")
  if (!clientSecret && !saved?.encryptedClientSecret) {
    return errorResult("Enter the GitHub OAuth App client secret.")
  }

  const next: SavedGithubOAuth = {
    clientId,
    encryptedClientSecret: clientSecret
      ? encryptSecret(clientSecret)
      : saved!.encryptedClientSecret,
    revision: randomUUID(),
  }
  const updated = await writeInstanceGithub(next, saved ?? undefined)
  if (!updated) return changed()
  revalidatePath("/admin/github")
  return { ok: true as const }
}
