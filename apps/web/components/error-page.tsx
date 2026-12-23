import { Alert02Icon, Home01Icon, RefreshIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { AccountFrame } from "@/components/account-frame"
import { Button } from "@/components/ui/button"

function ErrorNote() {
  return (
    <div className="relative mb-6 ml-1 w-fit" aria-hidden="true">
      <div className="absolute inset-0 -rotate-12 rounded-xl bg-workspace-chip ring-1 ring-foreground/5" />
      <div className="relative grid h-16 w-14 rotate-6 content-center gap-2 rounded-xl border bg-card px-2.5 shadow-sm">
        <HugeiconsIcon icon={Alert02Icon} className="mx-auto size-6 text-workspace-accent" />
        <div className="grid gap-1">
          <div className="h-0.5 rounded-full bg-foreground/20" />
          <div className="h-0.5 w-2/3 rounded-full bg-foreground/20" />
        </div>
      </div>
    </div>
  )
}

type ErrorPageProps = {
  workspace?: boolean
} & (
  | { title: string; description: string; retry?: never }
  | { title?: never; description?: never; retry: () => void }
)

export function ErrorPage({
  workspace,
  retry,
  title = "Something went wrong",
  description = "Backtick couldn’t load this page. Try again in a moment.",
}: ErrorPageProps) {
  const illustration = retry ? <ErrorNote /> : null
  const message = (
    <p className="mt-3 text-pretty text-muted-foreground leading-relaxed">
      {description}
    </p>
  )
  // Home is a redirect route handler. Use a document navigation even if the router failed.
  const home = (
    <Button
      nativeButton={false}
      // eslint-disable-next-line @next/next/no-html-link-for-pages
      render={<a href="/" />}
      variant={retry ? "ghost" : "default"}
      className="h-11 w-full rounded-xl font-semibold"
    >
      <HugeiconsIcon icon={Home01Icon} aria-hidden="true" />
      Go home
    </Button>
  )
  const action = retry ? (
    <Button className="h-11 w-full rounded-xl font-semibold" onClick={() => retry()}>
      <HugeiconsIcon icon={RefreshIcon} aria-hidden="true" />
      Try again
    </Button>
  ) : home

  if (workspace) {
    return (
      <main className="workspace-page flex flex-col px-6 py-10">
        <div className="m-auto w-full max-w-sm">
          {illustration}
          <h1 className="text-3xl font-bold">{title}</h1>
          {message}
          <div className="mt-8 grid gap-2">
            {action}
            {retry && home}
          </div>
        </div>
      </main>
    )
  }

  return (
    <AccountFrame
      title={title}
      illustration={illustration}
      footer={retry && (
        <footer className="mt-auto rounded-b-[inherit] border-t bg-workspace-tile px-5 py-2">
          {home}
        </footer>
      )}
    >
      {message}
      <div className="mt-8">{action}</div>
    </AccountFrame>
  )
}
