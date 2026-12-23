"use client"

import { useRouter } from "next/navigation"
import * as React from "react"

import type { Area } from "react-easy-crop"
import { IdentityImageCrop } from "@/components/identity-image-crop"
import { bytesPerMb, imageTooLargeMessage } from "@/lib/image-upload-limit"
import { WorkspaceBanner } from "@/components/workspace-banner"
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
  const title = {
    account: "Profile icon",
    workspace: "Workspace logo",
    banner: "Workspace banner",
  }[kind]
  const [editing, setEditing] = React.useState<{ src: string; file?: File }>()
  React.useEffect(
    () => () => {
      if (editing?.file) URL.revokeObjectURL(editing.src)
    },
    [editing],
  )
  const update = (area?: Area) => {
    const body = new FormData()
    if (area && editing) {
      body.set("crop", JSON.stringify(area))
      if (editing.file) body.set("file", editing.file)
      else body.set("currentId", editing.src.split("/").pop()!)
    } else body.set("remove", "true")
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
        setEditing(undefined)
        router.refresh()
        setFeedback({ message: area ? "Image saved." : "Image removed." })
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
          ? "Only workspace owners and admins can change this image."
          : uploadsEnabled
            ? `${kind === "banner" ? "Wide images work best on workspace home. " : ""}Use a PNG, JPEG, GIF, or WebP image up to ${imageUploadLimitMb} MB.`
            : "An instance admin must enable S3 to upload an image."
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        {kind === "banner" ? (
          imageUrl && (
            <WorkspaceBanner
              key={imageUrl}
              src={imageUrl}
              name={name}
              preview
            />
          )
        ) : (
          <IdentityAvatar
            name={name}
            kind={kind}
            imageUrl={imageUrl}
            className="size-14"
          />
        )}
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
                if (!file) return
                if (file.size > imageUploadLimitMb * bytesPerMb) {
                  setFeedback({
                    error: true,
                    message: imageTooLargeMessage(imageUploadLimitMb),
                  })
                  return
                }
                setFeedback(undefined)
                setEditing({ src: URL.createObjectURL(file), file })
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
            {editing && (
              <IdentityImageCrop
                src={editing.src}
                kind={kind}
                title={title}
                pending={pending}
                error={feedback?.error ? feedback.message : undefined}
                onCancel={() => {
                  setEditing(undefined)
                  setFeedback(undefined)
                }}
                onSave={update}
              />
            )}
            {imageUrl && (
              <Button
                type="button"
                variant="outline"
                disabled={!uploadsEnabled || pending}
                onClick={() => {
                  setFeedback(undefined)
                  setEditing({ src: imageUrl })
                }}
              >
                Crop
              </Button>
            )}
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
        {!editing && feedback && (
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
