import type * as React from "react"

export const SettingsPage = ({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) => (
  <div className="workspace-page settings-fields">
    <div className="workspace-page-inner @container/settings max-w-5xl">
      <header className="border-b border-border/75 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </header>
      {children}
    </div>
  </div>
)

export const SettingsRow = ({
  title,
  description,
  descriptionId,
  htmlFor,
  children,
}: {
  title: string
  description?: React.ReactNode
  descriptionId?: string
  htmlFor?: string
  children: React.ReactNode
}) => (
  <div className="grid gap-3 border-b border-border/75 py-5 @xl/settings:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] @xl/settings:gap-8 @xl/settings:py-6">
    <div className="min-w-0 text-sm">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="font-semibold">
          {title}
        </label>
      ) : (
        <h2 className="font-semibold">{title}</h2>
      )}
      {description ? (
        <p id={descriptionId} className="mt-1 wrap-anywhere text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
    <div className="min-w-0 max-w-xl">{children}</div>
  </div>
)
