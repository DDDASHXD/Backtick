"use client"
import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs"
import { cn } from "@backtick/shared/cn"
export function SharePublishDialog({
  title,
  tab,
  onTabChange,
  close,
  share,
  publish,
  busy = false,
}: {
  title: string
  tab: "share" | "publish"
  onTabChange: (value: "share" | "publish") => void
  close: () => void
  share: React.ReactNode
  publish: React.ReactNode
  busy?: boolean
}) {
  const publishing = tab === "publish"
  const shareTab = React.useRef<HTMLButtonElement>(null)
  const publishTab = React.useRef<HTMLButtonElement>(null)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent
        className={cn(
          "flex max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)]",
          publishing ? "sm:w-[calc(100%-2rem)] sm:max-w-5xl" : "sm:max-w-lg",
        )}
        initialFocus={publishing ? publishTab : shareTab}
        showCloseButton={!busy}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Share and publish note</DialogTitle>
          <DialogDescription>
            Manage the share link and public page for {title}.
          </DialogDescription>
        </DialogHeader>
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (!busy && (value === "share" || value === "publish"))
              onTabChange(value)
          }}
          className="min-h-0 gap-0"
        >
          <div className="shrink-0 border-b px-4 pe-12 sm:px-6 sm:pe-14">
            <TabsList
              aria-label="Sharing and publishing"
              variant="line"
              className="gap-2 p-0 group-data-horizontal/tabs:h-12"
            >
              <TabsTrigger
                ref={shareTab}
                value="share"
                disabled={Boolean(busy) && publishing}
                className="px-3 after:bottom-0!"
              >
                Share
              </TabsTrigger>
              <TabsTrigger
                ref={publishTab}
                value="publish"
                disabled={Boolean(busy) && !publishing}
                className="px-3 after:bottom-0!"
              >
                Publish
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent
            value="share"
            keepMounted
            className="settings-fields flex min-h-0 flex-col [&[hidden]]:hidden"
          >
            {share}
          </TabsContent>
          <TabsContent
            value="publish"
            keepMounted
            className="settings-fields flex min-h-0 flex-col [&[hidden]]:hidden"
          >
            {publish}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
