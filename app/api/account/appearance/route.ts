import { users } from "@/lib/db"
import {
  parseAppearancePatch,
  resolvePersonalAppearance,
} from "@/lib/personal-appearance"
import { getCurrentUser } from "@/lib/server/session"

const reply = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  })

export const GET = async () => {
  const user = await getCurrentUser()
  if (!user) return reply({ error: "Sign in first." }, 401)
  return reply({
    userId: user._id.toString(),
    snapshot: resolvePersonalAppearance(user),
  })
}

export const PATCH = async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) return reply({ error: "Sign in first." }, 401)

  const userId = user._id.toString()
  if (request.headers.get("X-WhackMD-Account") !== userId)
    return reply(
      { error: "Your session has changed. Reload the page and try again." },
      409
    )

  const patch = parseAppearancePatch(await request.json().catch(() => null))
  if (!patch) return reply({ error: "Choose valid appearance settings." }, 400)

  // Update only the selected fields so two devices can edit different settings independently.
  const { theme, textSize, mobileNavigation, editorLineNumbers } = patch
  const updated = await (
    await users()
  ).findOneAndUpdate(
    { _id: user._id, disabled: { $ne: true } },
    {
      $inc: { appearanceRevision: 1 },
      $set: {
        ...(theme && theme !== "inherit" ? { themeMode: theme } : {}),
        ...(textSize !== undefined ? { "appearance.textSize": textSize } : {}),
        ...(mobileNavigation !== undefined
          ? { "appearance.mobileNavigation": mobileNavigation }
          : {}),
        ...(editorLineNumbers !== undefined
          ? { "appearance.editorLineNumbers": editorLineNumbers }
          : {}),
      },
      ...(theme === "inherit" ? { $unset: { themeMode: "" } } : {}),
    },
    { returnDocument: "after" }
  )

  if (!updated) return reply({ error: "Sign in first." }, 401)
  return reply({ userId, snapshot: resolvePersonalAppearance(updated) })
}
