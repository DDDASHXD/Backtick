"use client"

import * as React from "react"
import Cropper, { type Area } from "react-easy-crop"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { IdentityImageKind } from "@/lib/identity-image-path"

export function IdentityImageCrop({
  src,
  kind,
  title,
  pending,
  error,
  onCancel,
  onSave,
}: {
  src: string
  kind: IdentityImageKind
  title: string
  pending: boolean
  error?: string
  onCancel: () => void
  onSave: (area: Area) => void
}) {
  const [crop, setCrop] = React.useState({ x: 0, y: 0 })
  const [zoom, setZoom] = React.useState(1)
  const [area, setArea] = React.useState<Area>()
  const [failed, setFailed] = React.useState(false)
  const banner = kind === "banner"
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onCancel()
      }}
    >
      <DialogContent
        showCloseButton={!pending}
        className="max-h-[92dvh] overflow-y-auto duration-0 sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>Crop {title.toLowerCase()}</DialogTitle>
          <DialogDescription>
            Drag or use the arrow keys to position the image. Scroll or pinch to
            zoom.
          </DialogDescription>
        </DialogHeader>
        <div
          className={`relative overflow-hidden rounded-xl bg-zinc-900 ${banner ? "aspect-[2/1]" : "h-[min(48dvh,22rem)]"} ${pending ? "pointer-events-none" : ""}`}
        >
          <Cropper
            image={src}
            aspect={banner ? 4.75 : 1}
            cropShape={kind === "account" ? "round" : "rect"}
            crop={crop}
            zoom={zoom}
            maxZoom={5}
            objectFit={banner ? "horizontal-cover" : "contain"}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropAreaChange={(_, pixels) => setArea(pixels)}
            mediaProps={{ onError: () => setFailed(true) }}
            cropperProps={{ "aria-label": "Position image" }}
          />
        </div>
        <div className="flex items-center gap-3">
          <label className="flex flex-1 items-center gap-3">
            Zoom
            <input
              type="range"
              min={1}
              max={5}
              step={0.01}
              value={zoom}
              disabled={pending}
              onChange={(event) => setZoom(event.target.valueAsNumber)}
              className="min-w-0 flex-1 accent-primary"
            />
          </label>
          <span className="w-12 text-right tabular-nums text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setZoom(1)
              setCrop({ x: 0, y: 0 })
            }}
          >
            Reset
          </Button>
        </div>
        {(failed || error) && (
          <p role="alert" className="text-sm text-destructive">
            {failed
              ? "Unable to load this image. Choose a different file."
              : error}
          </p>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={pending || failed || !area}
            onClick={() => area && onSave(area)}
          >
            {pending ? "Saving…" : "Save crop"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
