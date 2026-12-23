"use client"
import type * as React from "react"
import { searchUsers } from "@/lib/server/mutations"
import { PersonPicker } from "./person-picker"
export { emptyInviteRecipient, type InviteRecipient } from "./person-picker"

export function WorkspaceInviteRecipient(
  props: Omit<React.ComponentProps<typeof PersonPicker>, "searchUsers">,
) {
  return <PersonPicker {...props} searchUsers={searchUsers} />
}
