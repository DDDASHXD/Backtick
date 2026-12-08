"use client"

import { usePathname } from "next/navigation"
import * as React from "react"

import { addComment, removeComment } from "@/lib/server/mutations"
import type { CommentRecord } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

export const CommentThread = ({
  noteId,
  comments,
  enabled,
  signedIn,
}: {
  noteId: string
  comments: CommentRecord[]
  enabled: boolean
  signedIn: boolean
}) => {
  const pathname = usePathname()
  const [body, setBody] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  if (!enabled && comments.length === 0) return null

  return (
    <section className="mx-auto grid w-full max-w-2xl gap-4 px-6 py-8">
      <h2 className="text-lg font-medium">Discussion</h2>
      {comments.map((comment) => (
        <article key={comment.id} className="rounded-lg border p-3">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="font-medium">{comment.authorName}</span>
            <span className="text-muted-foreground">
              {new Date(comment.createdAt).toLocaleString()}
            </span>
          </div>
          <p className="whitespace-pre-wrap text-sm">{comment.body}</p>
          {signedIn ? (
            <button
              className="mt-2 text-xs text-muted-foreground"
              onClick={() => void removeComment(comment.id).then(() => window.location.reload())}
              type="button"
            >
              Remove
            </button>
          ) : null}
        </article>
      ))}
      {enabled && signedIn ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            setPending(true)
            void addComment(noteId, body).then((result) => {
              setPending(false)
              if (!result.ok) {
                setError(result.error)
                return
              }
              window.location.reload()
            })
          }}
        >
          <Textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Join the conversation"
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={pending} className="justify-self-end">
            Send
          </Button>
        </form>
      ) : null}
      {enabled && !signedIn ? (
        <p className="text-sm text-muted-foreground">
          <a className="underline" href={`/sign-in?next=${encodeURIComponent(pathname)}`}>
            Sign in
          </a>{" "}
          to comment.
        </p>
      ) : null}
    </section>
  )
}
