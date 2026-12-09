import {
  BookOpen01Icon,
  Edit02Icon,
  File01Icon,
  Presentation01Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import type * as React from "react"

import type { ShareView } from "@/lib/types"
import { cn } from "@/lib/utils"

const readerModes = [
  { value: "view", label: "View", icon: ViewIcon },
  { value: "book", label: "Book", icon: BookOpen01Icon },
  { value: "slide", label: "Slides", icon: Presentation01Icon },
  { value: "edit", label: "Edit", icon: Edit02Icon },
] as const

export const ReaderChrome = ({
  label,
  title,
  home,
  mode,
  canEdit,
  children,
}: {
  label: string
  title: string
  home: string
  mode?: ShareView
  canEdit?: boolean
  children?: React.ReactNode
}) => (
  <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-md">
    <a
      href="#reader-main"
      className="sr-only z-10 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:absolute focus:start-4 focus:top-2"
    >
      Skip to content
    </a>
    <div className="mx-auto flex min-h-14 max-w-[90rem] flex-wrap items-center justify-between gap-x-4 px-4 py-2 sm:px-7">
      <Link
        href={home}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg focus-visible:ring-2"
        title={title}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border bg-card text-brand-accent">
          <HugeiconsIcon
            icon={File01Icon}
            className="size-4"
            aria-hidden="true"
          />
        </span>
        <span className="grid min-w-0">
          <span className="truncate text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
            {label}
          </span>
          <span className="truncate text-sm leading-tight font-semibold">
            {title}
          </span>
        </span>
      </Link>
      {mode ? (
        <nav
          aria-label="Reader mode"
          className="order-last mt-2 flex w-full items-center gap-0.5 rounded-lg border bg-muted/50 p-0.5 sm:order-none sm:mt-0 sm:w-auto"
        >
          {readerModes
            .filter(({ value }) => value !== "edit" || canEdit)
            .map(({ value, label, icon }) => (
              <Link
                key={value}
                href={`${home}?view=${value}`}
                prefetch={false}
                aria-current={mode === value ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap focus-visible:ring-2 sm:flex-initial",
                  mode === value
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
                )}
              >
                <HugeiconsIcon
                  icon={icon}
                  className="size-3.5"
                  aria-hidden="true"
                />
                {label}
              </Link>
            ))}
        </nav>
      ) : null}
      {children ? (
        <div className="flex shrink-0 items-center gap-2">{children}</div>
      ) : null}
    </div>
  </header>
)
