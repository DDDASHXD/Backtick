"use client"

import { ImageUpload01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { isImageDropFile } from "@/lib/editor-image-drop"
import { cn } from "@/lib/utils"

export const NoteImageDialog = ({
  open,
  imageUploadLimitMb,
  onClose,
  onFiles,
}: {
  open: boolean
  imageUploadLimitMb: number
  onClose: () => void
  onFiles: (files: File[]) => void
}) => {
  const input = React.useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = React.useState(false)

  const takeFiles = (list: FileList | File[] | null | undefined) => {
    const files = Array.from(list ?? []).filter(isImageDropFile)
    if (!files.length) return
    onFiles(files)
    onClose()
  }

  React.useEffect(() => {
    if (!open) setDragging(false)
  }, [open])

  return (
    <>
      <span data-image-dialog hidden />
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose()
        }}
      >
        <DialogContent className="w-full max-w-md gap-4 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Insert image</DialogTitle>
            <DialogDescription>
              PNG, JPEG, GIF, or WebP up to {imageUploadLimitMb} MB.
            </DialogDescription>
          </DialogHeader>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            multiple
            className="hidden"
            onChange={(event) => {
              takeFiles(event.target.files)
              event.target.value = ""
            }}
          />
          <button
            type="button"
            className={cn(
              "flex min-h-44 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center transition-colors",
              dragging
                ? "border-foreground bg-muted/70"
                : "border-border bg-muted/30 hover:border-foreground/40 hover:bg-muted/50"
            )}
            onClick={() => input.current?.click()}
            onDragEnter={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = "copy"
              setDragging(true)
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node)) return
              setDragging(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              takeFiles(event.dataTransfer.files)
            }}
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-background ring-1 ring-foreground/10">
              <HugeiconsIcon
                icon={ImageUpload01Icon}
                strokeWidth={1.75}
                className="size-6 text-muted-foreground"
              />
            </span>
            <span className="grid gap-1">
              <span className="text-sm font-medium">
                {dragging ? "Drop images to upload" : "Drag and drop images here"}
              </span>
              <span className="text-xs text-muted-foreground">
                or click to choose files
              </span>
            </span>
          </button>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={() => input.current?.click()}>
              Browse files
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
