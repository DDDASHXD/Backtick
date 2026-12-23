"use client"

import { Notification01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import * as React from "react"
import { toast } from "sonner"

import { ActionContextMenu, type MenuAction } from "@/components/action-context-menu"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { refreshNotificationCount } from "@/hooks/use-notification-count"
import {
  markAllNotificationsRead,
  markNotificationRead,
  respondToInvitation,
} from "@/lib/server/mutations"
import type { NotificationRecord } from "@/lib/types"

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
})
const states: Record<Exclude<NotificationRecord["event"]["status"], "pending">, string> = {
  reminder: "Reminder",
  mention: "Mention",
  accepted: "Accepted",
  declined: "Declined",
  expired: "Expired",
  unavailable: "No longer available",
}

type InboxAction = () => Promise<{ ok: boolean; error?: string }>

const runAction = async (action: InboxAction) => {
  try {
    const result = await action()
    if (!result.ok) {
      toast.error(result.error ?? "Could not update notifications.")
      return
    }
    refreshNotificationCount()
  } catch {
    toast.error("Could not update notifications. Try again.")
  }
}

const NotificationRow = ({ item }: { item: NotificationRecord }) => {
  const [pending, startAction] = React.useTransition()
  const act = (action: InboxAction) => startAction(() => runAction(action))
  const event = item.event
  const accept = () => act(() => respondToInvitation(item.id, "accept"))
  const decline = () => act(() => respondToInvitation(item.id, "decline"))
  const markRead = () => act(() => markNotificationRead(item.id))
  const onOpen = () => {
    if (item.readAt) return
    // Keep the update alive across navigation, including opening a new tab.
    void fetch("/api/notifications/read", {
      method: "POST",
      headers: { "X-Notification-Id": item.id },
      keepalive: true,
    }).then(response => {
      if (response.ok) refreshNotificationCount()
      else toast.error("Could not mark notification as read.")
    }).catch(() => toast.error("Could not mark notification as read."))
  }
  const openLabel = event.type !== "invitation" ? "Open note" : "Open workspace"
  const menu: MenuAction[] = []
  if (event.status === "pending") {
    menu.push(
      { label: "Accept invitation", disabled: pending, onSelect: accept },
      { label: "Decline invitation", disabled: pending, onSelect: decline }
    )
  }
  if (event.href) menu.push({ label: openLabel, href: event.href, onSelect: onOpen })
  if (!item.readAt) {
    menu.push({
      label: "Mark as read",
      separatorBefore: true,
      disabled: pending,
      onSelect: markRead,
    })
  }

  return (
    <ActionContextMenu
      trigger={<li className={`relative flex items-start gap-3 px-4 py-4 sm:px-5 ${event.href ? "hover:bg-muted/50" : ""}`} />}
      actions={menu}
    >
      <div className="relative grid size-9 shrink-0 place-items-center rounded-lg border bg-muted text-muted-foreground">
        <HugeiconsIcon icon={Notification01Icon} aria-hidden="true" className="size-4" />
        {!item.readAt ? (
          <>
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-card"
            />
            <span className="sr-only">Unread</span>
          </>
        ) : null}
      </div>
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className={item.readAt ? "text-sm font-medium" : "text-sm font-semibold"}>
            {event.href ? (
              <Link
                href={event.href}
                onClick={onOpen}
                onAuxClick={e => { if (e.button === 1) onOpen() }}
                className="after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                {item.title}
              </Link>
            ) : item.title}
          </h2>
          <time dateTime={item.createdAt} className="text-xs text-muted-foreground">
            {date.format(new Date(item.createdAt))}
          </time>
        </div>
        <p className="text-sm break-words text-muted-foreground">{item.body}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {event.status === "pending" ? (
            <>
              <Button size="sm" disabled={pending} onClick={accept}>
                Accept
              </Button>
              <Button variant="outline" size="sm" disabled={pending} onClick={decline}>
                Decline
              </Button>
            </>
          ) : (
            <Badge variant="outline">{states[event.status]}</Badge>
          )}
          {event.href ? (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              className="relative"
              render={<Link href={event.href} onClick={onOpen} onAuxClick={e => { if (e.button === 1) onOpen() }} />}
            >
              {openLabel}
            </Button>
          ) : null}
          {!item.readAt ? (
            <Button className="relative" variant="ghost" size="sm" disabled={pending} onClick={markRead}>
              Mark as read
            </Button>
          ) : null}
        </div>
      </div>
    </ActionContextMenu>
  )
}

export const NotificationInbox = ({
  items,
  unread,
  older,
  isOlderPage,
}: {
  items: NotificationRecord[]
  unread: number
  older: string | null
  isOlderPage: boolean
}) => {
  const [markingAll, startMarkingAll] = React.useTransition()
  return (
    <main className="workspace-page">
      <div className="workspace-page-inner grid max-w-4xl gap-7">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <p className="text-xs font-medium text-muted-foreground">Inbox</p>
            <h1 className="workspace-title">Notifications</h1>
            <p className="text-sm text-muted-foreground">
              {unread ? `${unread} unread` : "You're all caught up."}
            </p>
          </div>
          <Button
            variant="secondary"
            className="rounded-full bg-workspace-tile px-3"
            disabled={!unread || markingAll}
            onClick={() => startMarkingAll(() => runAction(markAllNotificationsRead))}
          >
            {markingAll ? "Marking as read..." : "Mark all as read"}
          </Button>
        </header>
        <section
          className="overflow-hidden rounded-2xl bg-workspace-tile/55"
          aria-label="Notification history"
        >
          {items.length > 0 ? (
            <ul className="divide-y">
              {items.map((item) => (
                <NotificationRow key={item.id} item={item} />
              ))}
            </ul>
          ) : (
            <div className="grid justify-items-center gap-2 px-4 py-10 text-center">
              <HugeiconsIcon
                icon={Notification01Icon}
                aria-hidden="true"
                className="size-5 text-muted-foreground"
              />
              <p className="text-sm font-medium">
                {isOlderPage ? "No more notifications" : "No notifications yet"}
              </p>
              {!isOlderPage ? (
                <p className="text-sm text-muted-foreground">
                  Reminders, workspace invitations and account updates will appear here.
                </p>
              ) : null}
            </div>
          )}
        </section>
        {isOlderPage || older ? (
          <nav aria-label="Notification pages" className="flex items-center justify-between gap-2">
            {isOlderPage ? (
              <Link className="text-sm underline-offset-4 hover:underline" href="/notifications">
                Newest notifications
              </Link>
            ) : (
              <span />
            )}
            {older ? (
              <Link
                className="text-sm underline-offset-4 hover:underline"
                href={`/notifications?before=${older}`}
              >
                Older notifications
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>
    </main>
  )
}
