"use client"

import { useRouter } from "next/navigation"
import * as React from "react"
import { toast } from "sonner"

import { ActionHost, type ActionHostValue } from "@/components/action-host"

export const StandaloneHost = ({
  noteId,
  children,
}: {
  noteId: string
  children: React.ReactNode
}) => {
  const router = useRouter()
  const value = React.useMemo<ActionHostValue>(
    () => ({
      workspaceSlug: null,
      folderId: null,
      noteId,
      role: null,
      ui: {
        overlayOpen: false,
        openNewWorkspace: () => {},
        prompt: async () => null,
        confirm: async () => false,
        pickLocation: async () => null,
        toast: (message) => toast(message),
        navigate: (href) => router.push(href),
        refresh: () => router.refresh(),
      },
    }),
    [noteId, router]
  )
  return <ActionHost value={value}>{children}</ActionHost>
}
