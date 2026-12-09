import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  File01Icon,
  Folder01Icon,
  Menu01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"

import type { ReaderBranch, ReaderDestination } from "@/lib/reader-site"
import { cn } from "@/lib/utils"

const siteLink = (active: boolean) =>
  cn(
    "flex min-w-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-sm wrap-anywhere focus-visible:ring-2",
    active
      ? "bg-muted font-semibold text-foreground"
      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
  )

const SiteBranch = ({
  branch,
  current,
  trail,
}: {
  branch: ReaderBranch
  current: string
  trail: string[]
}) => (
  <>
    {branch.pages.map((page) => (
      <li key={page.id}>
        <Link
          href={page.href}
          aria-current={current === page.id ? "page" : undefined}
          className={siteLink(current === page.id)}
        >
          <HugeiconsIcon
            icon={File01Icon}
            className="size-4 shrink-0"
            aria-hidden="true"
          />
          <span>{page.title}</span>
        </Link>
      </li>
    ))}
    {branch.branches.map((child) => (
      <li key={child.id}>
        {child.pages.length || child.branches.length ? (
          <details open={trail.includes(child.id)} className="group/branch">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium wrap-anywhere hover:bg-muted/70 focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                className="size-3.5 shrink-0 group-open/branch:rotate-90"
                aria-hidden="true"
              />
              <span>{child.title}</span>
            </summary>
            <ul className="ms-4 grid gap-0.5 border-s ps-1.5">
              <li>
                <Link
                  href={child.href}
                  aria-current={current === child.id ? "page" : undefined}
                  className={siteLink(current === child.id)}
                >
                  Folder overview
                </Link>
              </li>
              <SiteBranch branch={child} current={current} trail={trail} />
            </ul>
          </details>
        ) : (
          <Link
            href={child.href}
            aria-current={current === child.id ? "page" : undefined}
            className={siteLink(current === child.id)}
          >
            <HugeiconsIcon icon={Folder01Icon} className="size-4 shrink-0" aria-hidden="true" />
            <span>{child.title}</span>
          </Link>
        )}
      </li>
    ))}
  </>
)

export const ReaderSiteNavigation = ({
  root,
  current,
  trail,
}: {
  root: ReaderBranch
  current: string
  trail: string[]
}) => {
  const tree = (
    <nav aria-label="Documentation">
      <ul className="grid gap-0.5">
        <li>
          <Link
            href={root.href}
            aria-current={current === root.id ? "page" : undefined}
            className={siteLink(current === root.id)}
          >
            <HugeiconsIcon
              icon={Folder01Icon}
              className="size-4 shrink-0"
              aria-hidden="true"
            />
            Site overview
          </Link>
        </li>
        <SiteBranch branch={root} current={current} trail={trail} />
      </ul>
    </nav>
  )

  return (
    <>
      <details className="group/mobile mb-6 rounded-xl border bg-card lg:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
          <HugeiconsIcon
            icon={Menu01Icon}
            className="size-4"
            aria-hidden="true"
          />
          Browse documentation
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            className="ms-auto size-4 group-open/mobile:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="max-h-[55svh] overflow-y-auto border-t p-2">{tree}</div>
      </details>
      <aside className="hidden min-w-0 lg:sticky lg:top-20 lg:block lg:max-h-[calc(100svh-6rem)] lg:self-start lg:overflow-y-auto lg:pe-3">
        <p className="px-2.5 pb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Documentation
        </p>
        {tree}
      </aside>
    </>
  )
}

export const ReaderBreadcrumbs = ({
  items,
}: {
  items: { title: string; href: string }[]
}) => (
  <nav aria-label="Breadcrumb" className="mb-6">
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
      {items.map(({ title, href }, index) => {
        const last = index === items.length - 1
        return (
          <li key={href} className="flex min-w-0 items-center gap-1.5">
            {index ? (
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                className="size-3 shrink-0"
                aria-hidden="true"
              />
            ) : null}
            {last ? (
              <span
                aria-current="page"
                className="font-medium wrap-anywhere text-foreground"
              >
                {title}
              </span>
            ) : (
              <Link
                href={href}
                className="rounded wrap-anywhere hover:text-foreground hover:underline focus-visible:ring-2"
              >
                {title}
              </Link>
            )}
          </li>
        )
      })}
    </ol>
  </nav>
)

export const ReaderPageLinks = ({
  previous,
  next,
}: {
  previous?: ReaderDestination
  next?: ReaderDestination
}) => {
  if (!previous && !next) return null
  return (
    <nav
      aria-label="Adjacent pages"
      className="mt-10 grid gap-2 border-t pt-6 sm:grid-cols-2"
    >
      {previous ? (
        <Link
          href={previous.href}
          rel="prev"
          className="group flex gap-2.5 rounded-xl border bg-card p-3.5 hover:bg-muted/60 focus-visible:ring-2"
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            className="mt-1 size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="grid min-w-0 gap-1">
            <span className="text-xs text-muted-foreground">Previous</span>
            <span className="text-sm font-semibold wrap-anywhere">
              {previous.title}
            </span>
          </span>
        </Link>
      ) : null}
      {next ? (
        <Link
          href={next.href}
          rel="next"
          className="group flex justify-end gap-2.5 rounded-xl border bg-card p-3.5 text-end hover:bg-muted/60 focus-visible:ring-2 sm:col-start-2"
        >
          <span className="grid min-w-0 gap-1">
            <span className="text-xs text-muted-foreground">Next</span>
            <span className="text-sm font-semibold wrap-anywhere">
              {next.title}
            </span>
          </span>
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            className="mt-1 size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </Link>
      ) : null}
    </nav>
  )
}

export const ReaderFolderContents = ({ branch }: { branch?: ReaderBranch }) => {
  if (!branch || (!branch.pages.length && !branch.branches.length))
    return (
      <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
        There are no published pages here yet.
      </p>
    )
  const entries = [
    ...branch.pages.map((page) => ({
      ...page,
      detail: page.description,
      icon: File01Icon,
    })),
    ...branch.branches.map((folder) => ({
      ...folder,
      detail: `${folder.pageCount} ${folder.pageCount === 1 ? "page" : "pages"}`,
      icon: Folder01Icon,
    })),
  ]
  return (
    <section aria-label="Published content" className="grid gap-3">
      <h2 className="text-base font-semibold">Browse this folder</h2>
      <ul className="grid min-w-0 gap-2.5 md:grid-cols-2">
        {entries.map(({ id, href, title, detail, icon }) => (
          <li key={id} className="min-w-0">
            <Link
              href={href}
              className="flex h-full items-start gap-3 rounded-xl border bg-card p-4 hover:bg-muted/60 focus-visible:ring-2"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border bg-background text-brand-accent">
                <HugeiconsIcon
                  icon={icon}
                  className="size-4"
                  aria-hidden="true"
                />
              </span>
              <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
                <span className="text-sm font-semibold">{title}</span>
                {detail ? (
                  <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {detail}
                  </span>
                ) : null}
              </span>
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                className="mt-1 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
