"use client"

import { useRouter } from "next/navigation"
import * as React from "react"

import { IdentityAvatar } from "@/components/identity-avatar"
import { SettingsGroup } from "@/components/settings-layout"
import { Button } from "@/components/ui/button"
import {
  identityImagePath,
  type IdentityImageKind,
} from "@/lib/identity-image-path"

export const IdentityImageSettings = ({
  name,
  kind,
  ownerId,
  imageUrl,
  uploadsEnabled,
  imageUploadLimitMb,
  canEdit = true,
}: {
  name: string
  kind: IdentityImageKind
  ownerId: string
  imageUrl?: string
  uploadsEnabled: boolean
  imageUploadLimitMb: number
  canEdit?: boolean
}) => {
  const router = useRouter()
  const picker = React.useRef<HTMLInputElement>(null)
  const [pending, startTransition] = React.useTransition()
  const [feedback, setFeedback] = React.useState<{
    message: string
    error?: boolean
  }>()
  const title = kind === "account" ? "Profile icon" : "Workspace logo"
  const update = (file?: File) => {
    const body = new FormData()
    if (file) body.set("file", file)
    else body.set("remove", "true")
    setFeedback(undefined)
    startTransition(async () => {
      try {
        const response = await fetch(identityImagePath(kind, ownerId), {
          method: "PATCH",
          body,
        })
        if (!response.ok) {
          const result = (await response.json().catch(() => null)) as {
            error?: string
          } | null
          throw new Error(result?.error ?? "The image could not be updated.")
        }
        router.refresh()
        setFeedback({ message: file ? "Image saved." : "Image removed." })
      } catch (error) {
        setFeedback({
          message:
            error instanceof Error
              ? error.message
              : "The image could not be updated.",
          error: true,
        })
      }
    })
  }

  return (
    <SettingsGroup
      title={title}
      description={
        !canEdit
          ? "Only workspace owners and admins can change this logo."
          : uploadsEnabled
            ? `Use a PNG, JPEG, GIF, or WebP image up to ${imageUploadLimitMb} MB.`
            : "An instance admin must enable S3 to upload an image."
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <IdentityAvatar
          name={name}
          kind={kind}
          imageUrl={imageUrl}
          className="size-14"
        />
        {canEdit && (
          <>
            <input
              ref={picker}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              hidden
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ""
                if (file) update(file)
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!uploadsEnabled || pending}
              onClick={() => picker.current?.click()}
            >
              {imageUrl ? "Replace image" : "Upload image"}
            </Button>
            {imageUrl && (
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => update()}
              >
                Remove image
              </Button>
            )}
          </>
        )}
        {feedback && (
          <p
            role={feedback.error ? "alert" : "status"}
            className={
              feedback.error
                ? "text-sm text-destructive"
                : "text-sm text-muted-foreground"
            }
          >
            {feedback.message}
          </p>
        )}
      </div>
    </SettingsGroup>
  )
}
