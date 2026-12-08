import type * as React from "react"

import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/ui/frame"
import { Label } from "@/components/ui/label"

export const SettingsPage = ({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) => (
  <div className="settings-fields h-full overflow-auto bg-background">
    <div className="workspace-page-inner @container/settings max-w-4xl space-y-5">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </header>
      {children}
    </div>
  </div>
)

export const SettingsGroup = ({
  title,
  description,
  descriptionId,
  children,
}: {
  title: string
  description?: React.ReactNode
  descriptionId?: string
  children: React.ReactNode
}) => (
  <Frame className="bg-settings-navigation">
    <FrameHeader>
      <FrameTitle role="heading" aria-level={2}>
        {title}
      </FrameTitle>
      {description ? (
        <FrameDescription id={descriptionId}>{description}</FrameDescription>
      ) : null}
    </FrameHeader>
    <FramePanel className="min-w-0 bg-card p-4 sm:p-5">{children}</FramePanel>
  </Frame>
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
  <div className="grid gap-3 border-b border-border/75 py-4 first:pt-0 last:border-b-0 last:pb-0 @xl/settings:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] @xl/settings:gap-6">
    <div className="min-w-0 text-sm">
      {htmlFor ? (
        <Label htmlFor={htmlFor} className="font-semibold">
          {title}
        </Label>
      ) : (
        <h3 className="font-semibold">{title}</h3>
      )}
      {description ? (
        <p
          id={descriptionId}
          className="mt-1 wrap-anywhere text-muted-foreground"
        >
          {description}
        </p>
      ) : null}
    </div>
    <div className="min-w-0">{children}</div>
  </div>
)
