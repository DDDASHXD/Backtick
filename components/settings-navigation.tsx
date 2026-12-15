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
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import type * as React from "react"

import { buttonVariants } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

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
  const active = [...sections, ...preferences, ...(admin ? administration : [])].find(
    ({ href }) => href === pathname
  )
  const links = (items: typeof personal) =>
    items.map(({ href, label, icon }) => (
      <Link
        key={href}
        href={href}
        aria-current={pathname === href ? "page" : undefined}
        className={cn(
          buttonVariants({ variant: "ghost", size: "lg" }),
          "w-full justify-start gap-2.5 text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-foreground aria-[current=page]:[&_svg]:text-brand-accent"
        )}
      >
        <HugeiconsIcon icon={icon} />
        <span className="truncate">{label}</span>
      </Link>
    ))

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-background md:grid md:grid-cols-[9.5rem_minmax(0,1fr)] lg:grid-cols-[11rem_minmax(0,1fr)] xl:grid-cols-[12.5rem_minmax(0,1fr)]">
      <nav
        aria-label={`${title} navigation`}
        className="shrink-0 border-b bg-settings-navigation px-4 py-3 md:overflow-y-auto md:border-e md:border-b-0 md:px-3 md:py-6 lg:px-4"
      >
        <p className="mb-1.5 px-1 text-xs font-semibold md:mb-5 md:px-2.5 md:text-sm">
          {title}
        </p>
        <div className="hidden gap-1 md:grid">{links(sections)}</div>
        {preferences.length > 0 && <div className="hidden md:block">
          <Separator className="my-4" />
          <p className="mb-2 px-2.5 text-xs font-medium text-muted-foreground">Plugin settings</p>
          <div className="grid min-w-0 grid-cols-1 gap-1">{links(preferences)}</div>
        </div>}
        {admin ? (
          <div className="hidden md:block">
            <Separator className="my-4" />
            <p className="mb-2 px-2.5 text-xs font-medium text-muted-foreground">
              Admin settings
            </p>
            <div className="grid gap-1">{links(administration)}</div>
          </div>
        ) : null}
        <div className="md:hidden">
          <Select
            value={active?.href ?? null}
            onValueChange={(href) => {
              if (href && href !== pathname) router.push(href)
            }}
          >
            <SelectTrigger
              aria-label={`${title} section`}
              className="h-10 w-full bg-card"
            >
              <SelectValue>
                {active && admin && active.href.startsWith("/admin")
                  ? `Admin settings / ${active.label}`
                  : active?.label}
              </SelectValue>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                <SelectLabel>{title}</SelectLabel>
                {sections.map(({ href, label }) => (
                  <SelectItem key={href} value={href}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
              {preferences.length > 0 && <SelectGroup>
                <SelectLabel>Plugin settings</SelectLabel>
                {preferences.map(({href,label}) => <SelectItem key={href} value={href}>{label}</SelectItem>)}
              </SelectGroup>}
              {admin ? (
                <>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel>Admin settings</SelectLabel>
                    {administration.map(({ href, label }) => (
                      <SelectItem key={href} value={href}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </>
              ) : null}
            </SelectContent>
          </Select>
        </div>
      </nav>
      <div className="min-h-0 min-w-0 flex-1">{children}</div>
    </div>
  )
}
