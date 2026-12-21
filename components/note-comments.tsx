"use client"

import { connectPreview } from "./comment-preview"
import * as React from "react"
import { createPortal } from "react-dom"
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog"
import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover"
import { reactions, type Message, type Reaction } from "@/lib/annotations"
import {
  Cancel01Icon,
  Edit02Icon,
  Delete02Icon,
  SmileIcon,
  CheckmarkCircle02Icon,
  Undo03Icon,
  ArrowUp02Icon,
  ReplyIcon,
  Tick02Icon,
  Message01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { annotations } from "@/lib/server/annotations"
import {
  validAnchor,
  type Anchor,
  type Change,
  type Thread,
} from "@/lib/annotations"
import { IdentityAvatar } from "./identity-avatar"
import { Button } from "./ui/button"
import { CommentComposer, CommentMarkdown } from "./comment-composer"
import type { Person } from "@/lib/todos"

type Rect = Pick<DOMRect, "left" | "right" | "top" | "bottom">
type Listener = (threads: readonly Thread[], active: string | null) => void
type Navigate = (anchor: Anchor) => void
type Popup = { anchor: Anchor; measure: () => Rect | null }
function createController(
  show: (id?: string) => void,
  close: () => void,
  offer: (popup: Popup | null) => void,
  compose: (a: Anchor) => void,
) {
  const listeners = new Set<Listener>(),
    navigation = new Set<Navigate>()
  let threads: Thread[] = [],
    active: string | null = null
  return {
    api: {
      open(id?: string) {
        show(id)
      },
      close,
      dismissOffer() {
        offer(null)
      },
      offer(anchor: Anchor, measure: Popup["measure"]) {
        offer(validAnchor(anchor) ? { anchor, measure } : null)
      },
      compose(anchor: Anchor) {
        if (validAnchor(anchor)) compose(anchor)
      },
      subscribe(fn: Listener) {
        listeners.add(fn)
        fn(threads, active)
        return () => {
          listeners.delete(fn)
        }
      },
      onNavigate(fn: Navigate) {
        navigation.add(fn)
        return () => {
          navigation.delete(fn)
        }
      },
    },
    update(next: Thread[], id: string | null) {
      threads = next
      active = id
      listeners.forEach((fn) => fn(next, id))
    },
    navigate(a: Anchor) {
      navigation.forEach((fn) => fn(a))
    },
  }
}
const Context = React.createContext<
  ReturnType<typeof createController>["api"] | null
>(null)
export const useComments = () => React.useContext(Context)
const Expanded = React.createContext(false)

export function CommentsToggle() {
  const api = useComments(),
    open = React.useContext(Expanded)
  if (!api) return null
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="shrink-0 rounded-full bg-sidebar-accent text-muted-foreground"
      aria-label={open ? "Close comments" : "Open comments"}
      title="Comments"
      aria-expanded={open}
      onClick={() => (open ? api.close() : api.open())}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden
      >
        <rect x="3" y="4" width="18" height="16" rx="4" />
        <path d="M15 4v16" />
      </svg>
    </Button>
  )
}

function IconAction({
  label,
  icon,
  primary,
  ...props
}: React.ComponentProps<typeof Button> & {
  label: string
  icon: typeof Message01Icon
  primary?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            aria-label={label}
            size="icon-sm"
            variant={primary ? "default" : "ghost"}
            className={
              primary
                ? "rounded-full"
                : "rounded-full text-muted-foreground hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground aria-pressed:bg-primary/20 aria-pressed:text-sidebar-foreground"
            }
            {...props}
          />
        }
      >
        <HugeiconsIcon icon={icon} aria-hidden />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function ReactionPicker({
  message,
  userId,
  toggle,
  pending,
}: {
  message: Message
  userId: string
  toggle: (emoji: Reaction, add: boolean) => void
  pending: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const mine = (emoji: Reaction) =>
    message.reactions?.[emoji]?.includes(userId) ?? false
  function react(emoji: Reaction) {
    setOpen(false)
    toggle(emoji, !mine(emoji))
  }
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={pending}
              className="rounded-full text-muted-foreground hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground"
              aria-label="Add reaction"
              title="Add reaction"
            />
          }
        >
          <HugeiconsIcon icon={SmileIcon} />
        </PopoverTrigger>
        <PopoverContent
          side="top"
          className="grid w-fit grid-cols-6 gap-1 rounded-2xl p-2 shadow-lg"
          aria-label="Reactions"
        >
          {reactions.map((emoji) => (
            <Button
              key={emoji}
              size="icon"
              variant="ghost"
              className="rounded-full text-lg aria-pressed:bg-primary/20"
              aria-pressed={mine(emoji)}
              onClick={() => react(emoji)}
            >
              {emoji}
            </Button>
          ))}
        </PopoverContent>
      </Popover>
      {reactions.map((emoji) => {
        const count = message.reactions?.[emoji]?.length
        return count ? (
          <Button
            key={emoji}
            size="xs"
            variant="ghost"
            className="rounded-full bg-sidebar-foreground/10 px-2 text-xs hover:bg-sidebar-foreground/15 hover:text-sidebar-foreground aria-pressed:bg-primary/25 aria-pressed:ring-1 aria-pressed:ring-primary/60"
            disabled={pending}
            aria-pressed={mine(emoji)}
            aria-label={emoji + " · " + count + " reactions"}
            onClick={() => react(emoji)}
          >
            {emoji} {count}
          </Button>
        ) : null
      })}
    </>
  )
}

function Composer({
  people,
  initial = "",
  pending,
  send,
  cancel,
}: {
  people: Person[]
  initial?: string
  pending: boolean
  send: (body: string) => void
  cancel: () => void
}) {
  const [body, set] = React.useState(initial)
  return (
    <form
      className="grid min-w-0 grid-cols-1 rounded-xl border border-sidebar-border bg-sidebar/70 p-1.5 focus-within:border-primary/80 focus-within:ring-2 focus-within:ring-primary/15"
      onSubmit={(e) => {
        e.preventDefault()
        if (body.trim() && !pending) send(body.trim())
      }}
    >
      <CommentComposer
        people={people}
        initial={initial}
        pending={pending}
        onChange={set}
        cancel={cancel}
      />
      <div className="flex items-center justify-end gap-1 pt-1">
        <IconAction
          label="Discard"
          icon={Cancel01Icon}
          disabled={pending}
          onClick={cancel}
        />
        <IconAction
          primary
          type="submit"
          label={initial ? "Save" : "Send"}
          icon={initial ? Tick02Icon : ArrowUp02Icon}
          disabled={!body.trim() || pending}
        />
      </div>
    </form>
  )
}

export function NoteComments({
  people,
  noteId,
  viewer,
  manager,
  children,
}: {
  people: Person[]
  noteId: string
  viewer: { id: string; name: string; avatarUrl?: string }
  manager: boolean
  children: React.ReactNode
}) {
  const [threads, setThreads] = React.useState<Thread[]>([])
  const [open, setOpen] = React.useState(false)
  const [active, select] = React.useState<string | null>(null)
  const [resolved, filter] = React.useState(false)
  const [popup, offer] = React.useState<Popup | null>(null)
  const [draft, compose] = React.useState<Anchor | null>(null)
  const [editing, edit] = React.useState<string | null>(null)
  const [deleting, setDeleting] = React.useState<Extract<
    Change,
    { type: "delete" }
  > | null>(null)
  const [pending, busy] = React.useState(false)
  const [error, fail] = React.useState("")
  const root = React.useRef<HTMLDivElement>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const version = React.useRef(0)
  const [controller] = React.useState(() =>
    createController(
      (id) => {
        setOpen(true)
        offer(null)
        if (id) {
          select(id)
          filter(false)
          edit(null)
        }
      },
      () => {
        setOpen(false)
        offer(null)
      },
      offer,
      (a) => {
        setOpen(true)
        offer(null)
        select(null)
        edit(null)
        filter(false)
        compose(a)
      },
    ),
  )
  React.useEffect(() => {
    if (root.current) return connectPreview(root.current, controller.api)
  }, [controller])
  React.useEffect(() => {
    let disposed = false
    async function refresh() {
      if (document.hidden || pending) return
      const token = ++version.current
      try {
        const data = await annotations(noteId)
        if (!disposed && token === version.current) {
          setThreads((prev) =>
            JSON.stringify(prev) === JSON.stringify(data) ? prev : data,
          )
          fail((prev) => (prev === "Could not load comments." ? "" : prev))
        }
      } catch {
        if (!disposed && token === version.current)
          fail("Could not load comments.")
      }
    }
    void refresh()
    const timer = setInterval(refresh, open ? 6000 : 30000)
    window.addEventListener("focus", refresh)
    return () => {
      disposed = true
      clearInterval(timer)
      window.removeEventListener("focus", refresh)
    }
  }, [noteId, open, pending])
  async function change(action: Change) {
    if (pending) return
    busy(true)
    version.current++
    fail("")
    try {
      const data = await annotations(noteId, action)
      setThreads(data)
      if (action.type !== "react") edit(null)
      if (action.type === "delete") {
        setDeleting(null)
        if (active === action.id && !data.some((t) => t.id === active))
          select(null)
      }
      if (action.type === "create") {
        compose(null)
        select(
          data.findLast((t) => t.messages[0].userId === viewer.id)?.id ?? null,
        )
      }
      if (action.type === "resolve") select(null)
    } catch {
      fail("Could not save your change. Please try again.")
    } finally {
      busy(false)
    }
  }
  React.useEffect(
    () => controller.update(threads, open ? active : null),
    [controller, threads, open, active],
  )
  React.useEffect(() => {
    if (open && active)
      list.current
        ?.querySelector('[data-thread="' + CSS.escape(active) + '"]')
        ?.scrollIntoView({ block: "nearest" })
    if (draft && open) list.current?.scrollTo(0, 0)
  }, [active, open, draft])
  const popupButton = React.useRef<HTMLButtonElement>(null)
  React.useLayoutEffect(() => {
    if (!popup) return
    const viewport = window.visualViewport
    let frame = 0
    function position() {
      frame = 0
      const button = popupButton.current
      if (!button) return
      const rect = popup?.measure()
      const left = viewport?.offsetLeft ?? 0
      const top = viewport?.offsetTop ?? 0
      const bottom = top + (viewport?.height ?? innerHeight)
      const right = left + (viewport?.width ?? innerWidth)
      if (!rect || rect.bottom < top || rect.top > bottom || rect.right < left || rect.left > right) {
        button.style.visibility = "hidden"
        return
      }
      button.style.visibility = "visible"
      const w = button.offsetWidth, h = button.offsetHeight
      const gap = matchMedia("(pointer: coarse)").matches ? 22 : 7
      button.style.left = Math.max(left+6, Math.min(right-w-6,(rect.left+rect.right-w)/2))+"px"
      button.style.top = Math.max(top+4, Math.min(bottom-h-4,
        rect.bottom+gap+h < bottom ? rect.bottom+gap : rect.top-h-gap))+"px"
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(position)
    }
    position()
    const hide = () => offer(null)
    const click = (e: Event) => {
      if (!(e.target as Element)?.closest?.("[data-comment-popup]")) hide()
    }
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" ||
        (e.target instanceof Element && e.target.closest(".cm-editor"))
      )
        hide()
    }
    document.addEventListener("pointerdown", click, true)
    document.addEventListener("scroll", schedule, true)
    window.addEventListener("resize", schedule)
    viewport?.addEventListener("resize", schedule)
    viewport?.addEventListener("scroll", schedule)
    document.addEventListener("keydown", key)
    return () => {
      document.removeEventListener("pointerdown", click, true)
      cancelAnimationFrame(frame)
      document.removeEventListener("scroll", schedule, true)
      window.removeEventListener("resize", schedule)
      viewport?.removeEventListener("resize", schedule)
      viewport?.removeEventListener("scroll", schedule)
      document.removeEventListener("keydown", key)
    }
  }, [popup])
  const deletingThread =
    deleting &&
    threads.some(
      (t) => t.id === deleting.id && t.messages[0]?.id === deleting.messageId,
    )
  const visible = threads.filter((t) => t.resolved === resolved)
  return (
    <Context.Provider value={controller.api}>
      <Expanded.Provider value={open}>
        <div className="relative flex h-full min-h-0" ref={root}>
          <div className="group/comments relative min-w-0 flex-1">
            {children}
            <div className="absolute end-3 top-3 z-10 group-has-[[data-slot=note-editor-header]]/comments:hidden">
              <CommentsToggle />
            </div>
          </div>
          <aside
            inert={!open}
            aria-label="Comments"
            data-open={open}
            className="note-comments min-h-0 shrink-0 overflow-clip bg-sidebar text-sidebar-foreground max-md:absolute max-md:inset-y-0 max-md:end-0 max-md:z-30"
          >
            <div className="flex h-full w-[min(20rem,90vw)] flex-col ps-2">
              <div className="flex items-center gap-2 px-2 py-2 text-sm">
                <HugeiconsIcon icon={Message01Icon} size={16} />
                <h2 className="flex flex-1 items-center gap-2 font-medium">
                  {resolved ? "Resolved" : "Comments"}{" "}
                  <span className="rounded-full bg-sidebar-accent px-2 py-0.5 text-xs text-muted-foreground">
                    {visible.length}
                  </span>
                </h2>
                <IconAction
                  icon={resolved ? Message01Icon : CheckmarkCircle02Icon}
                  label={
                    resolved ? "Show open comments" : "Show resolved comments"
                  }
                  aria-pressed={resolved}
                  onClick={() => {
                    filter(!resolved)
                    select(null)
                    edit(null)
                  }}
                />
                <IconAction
                  icon={Cancel01Icon}
                  label="Close comments panel"
                  onClick={controller.api.close}
                />
              </div>
              {error && (
                <p role="alert" className="p-3 text-xs text-destructive">
                  {error}
                </p>
              )}
              <div
                className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-1"
                ref={list}
              >
                {draft && (
                  <div className="space-y-3 rounded-xl border border-primary/60 bg-sidebar-accent p-3 text-sm">
                    <div className="flex items-center gap-2 font-medium">
                      <IdentityAvatar
                        kind="account"
                        name={viewer.name}
                        imageUrl={viewer.avatarUrl}
                        className="size-6"
                      />
                      {viewer.name}
                    </div>
                    <blockquote className="line-clamp-3 border-s-2 border-primary ps-2 wrap-anywhere text-muted-foreground">
                      {draft.quote}
                    </blockquote>
                    <Composer
                      people={people}
                      pending={pending}
                      send={(body) =>
                        change({ type: "create", anchor: draft, body })
                      }
                      cancel={() => compose(null)}
                    />
                  </div>
                )}
                {!visible.length && !draft && !error && (
                  <p className="px-6 py-10 text-center text-sm text-muted-foreground">
                    {resolved
                      ? "No resolved comments."
                      : "Select text in the note and choose Comment to start a conversation."}
                  </p>
                )}
                {visible.map(({ id, anchor, messages }) => (
                  <article
                    key={id}
                    data-thread={id}
                    onClick={(event) => {
                      const target = event.target
                      if (
                        !(target instanceof Element) ||
                        !event.currentTarget.contains(target)
                      )
                        return
                      if (
                        target.closest(
                          "button:not([data-passage]), form, input, textarea, a, [role=button]",
                        )
                      )
                        return
                      select(id)
                      controller.navigate(anchor)
                    }}
                    className={
                      "cursor-pointer space-y-3 rounded-2xl border bg-sidebar-accent/65 px-3.5 pt-3.5 pb-2 text-sm wrap-anywhere transition-colors hover:bg-sidebar-accent " +
                      (active === id
                        ? "border-primary/50"
                        : "border-sidebar-border")
                    }
                  >
                    <button
                      className="line-clamp-2 w-full border-s-2 border-primary/70 ps-2 text-start text-[13px] leading-5 text-sidebar-foreground/75 hover:text-sidebar-foreground"
                      title="Go to passage"
                      type="button"
                      data-passage
                    >
                      {anchor.quote}
                    </button>
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className="space-y-2 [&+div]:border-t [&+div]:border-sidebar-border [&+div]:pt-3"
                      >
                        <div className="flex items-center gap-2">
                          <IdentityAvatar
                            name={m.name}
                            imageUrl={m.avatarUrl}
                            kind="account"
                            className="size-6"
                          />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {m.name}
                          </span>
                          <time
                            className="text-[11px] text-muted-foreground"
                            title={new Date(m.time).toLocaleString()}
                          >
                            {new Date(m.time).toLocaleString(undefined, {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </time>
                        </div>
                        {editing === m.id ? (
                          <Composer
                            people={people}
                            pending={pending}
                            initial={m.body}
                            send={(body) =>
                              change({
                                type: "edit",
                                id,
                                messageId: m.id,
                                body,
                              })
                            }
                            cancel={() => edit(null)}
                          />
                        ) : (
                          <>
                            <CommentMarkdown body={m.body} people={people} />
                            <div className="-ms-1 flex flex-wrap items-center gap-1">
                              <ReactionPicker
                                message={m}
                                userId={viewer.id}
                                pending={pending}
                                toggle={(emoji, add) =>
                                  change({
                                    type: "react",
                                    id,
                                    messageId: m.id,
                                    emoji,
                                    add,
                                  })
                                }
                              />
                              {!resolved &&
                                (m === messages[0] ||
                                  m === messages.at(-1)) && (
                                  <IconAction
                                    icon={ReplyIcon}
                                    label="Reply"
                                    disabled={pending}
                                    onClick={() => {
                                      select(id)
                                      edit(id)
                                    }}
                                  />
                                )}
                              <div className="ms-auto flex items-center">
                                {viewer.id === m.userId && (
                                  <IconAction
                                    icon={Edit02Icon}
                                    label="Edit comment"
                                    disabled={pending}
                                    onClick={() => edit(m.id)}
                                  />
                                )}
                                {(manager || viewer.id === m.userId) && (
                                  <IconAction
                                    icon={Delete02Icon}
                                    label={
                                      m === messages[0]
                                        ? "Delete thread"
                                        : "Delete reply"
                                    }
                                    disabled={pending}
                                    onClick={() =>
                                      setDeleting({
                                        type: "delete",
                                        id,
                                        messageId: m.id,
                                      })
                                    }
                                  />
                                )}
                                {m === messages[0] && (
                                  <IconAction
                                    icon={
                                      resolved
                                        ? Undo03Icon
                                        : CheckmarkCircle02Icon
                                    }
                                    label={
                                      resolved
                                        ? "Reopen thread"
                                        : "Resolve thread"
                                    }
                                    disabled={pending}
                                    onClick={() =>
                                      change({
                                        type: "resolve",
                                        id,
                                        resolved: !resolved,
                                      })
                                    }
                                  />
                                )}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                    {editing === id && (
                      <Composer
                        people={people}
                        pending={pending}
                        send={(body) => change({ type: "reply", id, body })}
                        cancel={() => edit(null)}
                      />
                    )}
                  </article>
                ))}
              </div>
            </div>
          </aside>
          <Dialog
            open={!!deleting}
            onOpenChange={(next) => {
              if (!next && !pending) setDeleting(null)
            }}
          >
            <DialogContent className="sm:max-w-sm" showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>
                  {deletingThread ? "Delete thread?" : "Delete reply?"}
                </DialogTitle>
                <DialogDescription>
                  {deletingThread
                    ? "This comment, all replies, and their reactions will be permanently deleted."
                    : "Only this reply and its reactions will be permanently deleted."}
                </DialogDescription>
              </DialogHeader>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() => setDeleting(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={pending}
                  onClick={() => deleting && change(deleting)}
                >
                  <HugeiconsIcon icon={Delete02Icon} />
                  Delete
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          {popup &&
            createPortal(
              <Button
                data-comment-popup
                className="fixed z-50 rounded-full border bg-popover text-popover-foreground shadow-lg hover:bg-accent"
                ref={popupButton}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => controller.api.compose(popup.anchor)}
              >
                <HugeiconsIcon icon={Message01Icon} />
                Comment
              </Button>,
              document.body,
            )}
        </div>
      </Expanded.Provider>
    </Context.Provider>
  )
}
