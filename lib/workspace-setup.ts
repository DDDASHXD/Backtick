import { isEmail, normalizeEmail, slugify } from "./slug"

export type WorkspaceInviteDraft = {
  email: string
  role: "member" | "admin"
  selectedUserId?: string
}

export type WorkspaceSetup = {
  name: string
  slug: string
  invites: WorkspaceInviteDraft[]
}

export const maxWorkspaceInvites = 20
export const suggestWorkspaceSlug = (name: string) => slugify(name).replace(/-+$/, "")
export const isWorkspaceSlug = (value: string) =>
  value.length <= 60 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)

export const parseWorkspaceSetup = (value: unknown) => {
  if (!value || typeof value !== "object") return { error: "Enter workspace details." } as const
  const { name, slug, invites } = value as Partial<WorkspaceSetup>
  const trimmed = typeof name === "string" ? name.trim() : ""
  if (!trimmed || trimmed.length > 80) {
    return { error: "Enter a workspace name of up to 80 characters." } as const
  }
  if (typeof slug !== "string" || (slug && !isWorkspaceSlug(slug))) {
    return {
      error:
        "Use up to 60 lowercase letters, numbers, and single hyphens for the workspace address.",
    } as const
  }
  if (!Array.isArray(invites) || invites.length > maxWorkspaceInvites) {
    return {
      error: `Add up to ${maxWorkspaceInvites} invitations at a time.`,
    } as const
  }
  const recipients = new Set<string>()
  const parsedInvites: WorkspaceInviteDraft[] = []
  for (const invite of invites) {
    if (!invite || typeof invite.email !== "string" || !["member", "admin"].includes(invite.role)) {
      return {
        error: "An invitation has an invalid recipient or role.",
      } as const
    }
    const { selectedUserId } = invite
    if (
      selectedUserId !== undefined &&
      (typeof selectedUserId !== "string" || !/^[0-9a-f]{24}$/.test(selectedUserId))
    ) {
      return { error: "Select the invitation recipient again." } as const
    }
    const email = normalizeEmail(invite.email)
    if (!isEmail(email) || email.length > 254 || recipients.has(email)) {
      return {
        error: "Enter a valid, distinct email address for each invitation.",
      } as const
    }
    recipients.add(email)
    parsedInvites.push({ email, role: invite.role, ...(selectedUserId ? { selectedUserId } : {}) })
  }
  return { setup: { name: trimmed, slug, invites: parsedInvites } } as const
}
