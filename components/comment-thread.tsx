"use client"

import { Message01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import * as React from "react"

import { addComment, removeComment } from "@/lib/server/mutations"
import type { CommentContext, CommentRecord, PublicationCommentAudience } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

const commentDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
})

export const CommentThread = ({
  noteId,
  comments,
  context,
  returnTo,
  signedIn,
  canPost = signedIn,
  audience = "signed-in",
}: {
  noteId: string
  comments: (CommentRecord & { canRemove: boolean })[]
  context: CommentContext
  returnTo: string
  signedIn: boolean
  canPost?: boolean
  audience?: PublicationCommentAudience
}) => {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [body, setBody] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [removingId, setRemovingId] = React.useState<string | null>(null)

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!canPost || pending || !body.trim()) return
    setError(null)
    startTransition(async () => {
      try {
        const result = await addComment(noteId, body, context)
        if (!result.ok) {
          setError(result.error)
          return
        }
        setBody("")
        router.refresh()
      } catch {
        setError("Could not send your comment. Please try again.")
      }
    })
  }

  const remove = (id: string) => {
    setError(null)
    setRemovingId(id)
    startTransition(async () => {
      try {
        const result = await removeComment(id, context)
        if (!result.ok) {
          setError(result.error)
          return
        }
        router.refresh()
      } catch {
        setError("Could not remove the comment. Please try again.")
      } finally {
        setRemovingId(null)
      }
    })
  }

  return (
    <section
      id="discussion"
      aria-labelledby="discussion-heading"
      className="grid min-w-0 scroll-mt-32 gap-5 border-t pt-7"
    >
      <div className="flex items-center gap-2">
        <HugeiconsIcon
          icon={Message01Icon}
          className="size-5 text-muted-foreground"
          aria-hidden="true"
        />
        <h2 id="discussion-heading" className="text-lg font-semibold">
          Discussion
        </h2>
        <span
          className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
          aria-label={`${comments.length} comments`}
        >
          {comments.length}
        </span>
      </div>
      {comments.length ? (
        <ol className="divide-y overflow-hidden rounded-xl border bg-card">
          {comments.map((comment) => (
            <li key={comment.id} className="grid gap-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                <span className="font-medium wrap-anywhere">
                  {comment.authorName}
                </span>
                <time
                  dateTime={comment.createdAt}
                  className="text-xs text-muted-foreground"
                >
                  {commentDate.format(new Date(comment.createdAt))}
                </time>
              </div>
              <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
                {comment.body}
              </p>
              {comment.canRemove ? (
                <button
                  className="justify-self-start rounded text-xs font-medium text-muted-foreground underline-offset-4 hover:text-destructive hover:underline focus-visible:ring-2 disabled:opacity-50"
                  onClick={() => remove(comment.id)}
                  disabled={pending}
                  type="button"
                >
                  {removingId === comment.id ? "Removing…" : "Remove"}
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      )}
      {canPost ? (
        <form className="grid gap-3" onSubmit={submit} aria-busy={pending}>
          <label htmlFor="discussion-comment" className="text-sm font-medium">
            Leave a comment
          </label>
          <Textarea
            id="discussion-comment"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Join the conversation"
            className="min-h-24 bg-card"
            maxLength={2000}
            disabled={pending}
            required
          />
          <Button
            type="submit"
            disabled={pending || !body.trim()}
            className="justify-self-end"
          >
            {pending && !removingId ? "Sending…" : "Post comment"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          {audience === "workspace"
            ? "Only workspace members can comment."
            : audience === "managers"
              ? "Only note managers can comment."
              : null}
          {!signedIn ? (
            <>
              {audience !== "signed-in" ? " " : null}
              <Link
                className="font-medium text-foreground underline underline-offset-4"
                href={`/sign-in?next=${encodeURIComponent(returnTo)}`}
              >
                Sign in
              </Link>{" "}
              to comment.
            </>
          ) : null}
        </p>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  )
}
