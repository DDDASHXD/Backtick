"use client"

import { usePlugins } from "./plugin-host"
import { settingsPath, pluginIcon } from "./plugin-ui"
import { useExperimentals } from "@/components/experimentals"
import {
  PuzzleIcon,
  Store01Icon,
  ApiIcon,
  Database01Icon,
  Folder01Icon,
  GithubIcon,
  TestTubeIcon,
  Notification01Icon,
  PaintBoardIcon,
  Setting07Icon,
  SourceCodeIcon,
  UserCircleIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { usePathname, useRouter } from "next/navigation"
import type * as React from "react"
import { SettingsShell } from "./ui/settings-shell"

const personal = [
  { href: "/settings", label: "Appearance", icon: PaintBoardIcon },
  { href: "/settings/editor", label: "Editor", icon: SourceCodeIcon },
  { href: "/settings/notifications", label: "Notifications", icon: Notification01Icon },
  { href: "/settings/account", label: "Account", icon: UserCircleIcon },
  { href: "/settings/plugins", label: "Plugins", icon: PuzzleIcon },
  { href: "/settings/developer", label: "Developer", icon: ApiIcon },
]

const adminSections = [
  { href: "/admin", label: "Overview", icon: Setting07Icon },
  { href: "/admin/users", label: "Users", icon: UserGroupIcon },
  { href: "/admin/appearance", label: "Appearance", icon: PaintBoardIcon },
  { href: "/admin/storage", label: "Storage", icon: Database01Icon },
  { href: "/admin/plugins", label: "Plugin store", icon: Store01Icon },
  { href: "/admin/experimentals", label: "Experimentals", icon: TestTubeIcon },
  { href: "/admin/github", label: "GitHub", icon: GithubIcon },
]

export const SettingsNavigation = ({
  children,
  admin = false,
  workspace,
}: {
  children: React.ReactNode
  admin?: boolean
  workspace?: string
}) => {
  const { github } = useExperimentals()
  const administration = adminSections.filter(({ href }) => github || href !== "/admin/github")
  const pathname = usePathname()
  const router = useRouter()
  const title = workspace ? "Workspace" : "Settings"
  const sections = workspace
    ? [
        {
          href: `/w/${workspace}/settings`,
          label: "General",
          icon: Folder01Icon,
        },
        {
          href: `/w/${workspace}/settings/members`,
          label: "Members",
          icon: UserGroupIcon,
        },
      ]
    : personal
  const plugins = usePlugins()
  const preferences = workspace ? [] : plugins.items.filter(p => p.active).map(({m}) => ({
    href: settingsPath(m), label: m.name, icon: pluginIcon(m)
  }))
  return <SettingsShell title={title} sections={sections} preferences={preferences}
    administration={admin ? administration : []} pathname={pathname} onNavigate={router.push}>
    {children}
  </SettingsShell>
}
