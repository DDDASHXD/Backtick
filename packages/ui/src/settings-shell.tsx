"use client"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import type { IconSvgElement } from "@hugeicons/react"
import type * as React from "react"

import { buttonVariants } from "./button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select"
import { Separator } from "./separator"
import { cn } from "@backtick/shared/cn"

export type SettingsSection = {
  href: string
  label: string
  icon: IconSvgElement
}
export function SettingsShell({
  title,
  sections,
  preferences = [],
  administration = [],
  pathname,
  onNavigate,
  children,
}: {
  title: string
  sections: SettingsSection[]
  preferences?: SettingsSection[]
  administration?: SettingsSection[]
  pathname: string
  onNavigate: (href: string) => void
  children: React.ReactNode
}) {
  const admin = administration.length > 0
  const active = [
    ...sections,
    ...preferences,
    ...(admin ? administration : []),
  ].find(({ href }) => href === pathname)
  const links = (items: SettingsSection[]) =>
    items.map(({ href, label, icon }) => (
      <Link
        key={href}
        href={href}
        onNavigate={(event) => {
          event.preventDefault()
          onNavigate(href)
        }}
        aria-current={pathname === href ? "page" : undefined}
        className={cn(
          buttonVariants({ variant: "ghost", size: "lg" }),
          "w-full justify-start gap-2.5 text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-foreground aria-[current=page]:[&_svg]:text-brand-accent",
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
        {preferences.length > 0 && (
          <div className="hidden md:block">
            <Separator className="my-4" />
            <p className="mb-2 px-2.5 text-xs font-medium text-muted-foreground">
              Plugin settings
            </p>
            <div className="grid min-w-0 grid-cols-1 gap-1">
              {links(preferences)}
            </div>
          </div>
        )}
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
              if (href && href !== pathname) onNavigate(href)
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
              {preferences.length > 0 && (
                <SelectGroup>
                  <SelectLabel>Plugin settings</SelectLabel>
                  {preferences.map(({ href, label }) => (
                    <SelectItem key={href} value={href}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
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
