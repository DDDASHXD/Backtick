"use client"

import * as React from "react"
import { prefersDarkTitle } from "@/lib/banner-contrast"

export function WorkspaceBanner({
  src,
  name,
  preview = false,
}: {
  src: string
  name: string
  preview?: boolean
}) {
  const photo = React.useRef<HTMLImageElement>(null)
  const title = React.useRef<HTMLHeadingElement>(null)
  const [dark, setDark] = React.useState(false)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    const image = photo.current
    const text = title.current
    if (!image || !text) return
    const canvas = document.createElement("canvas")
    canvas.width = 48
    canvas.height = 12
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return

    const sample = () => {
      if (!image.naturalWidth || !text.offsetWidth || !text.offsetHeight) return
      // Mirror centered object-cover, mapping just the title bounds onto the canvas.
      const scale = Math.max(
        image.width / image.naturalWidth,
        image.height / image.naturalHeight,
      )
      const width = image.naturalWidth * scale
      const height = image.naturalHeight * scale
      const x = canvas.width / text.offsetWidth
      const y = canvas.height / text.offsetHeight
      ctx.fillStyle = "#18181b"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(
        image,
        ((image.width - width) / 2 - text.offsetLeft) * x,
        ((image.height - height) / 2 - text.offsetTop) * y,
        width * x,
        height * y,
      )
      setDark(
        prefersDarkTitle(
          ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        ),
      )
    }
    const observer = new ResizeObserver(sample)
    observer.observe(image)
    observer.observe(text)
    image.addEventListener("load", sample)
    sample()
    return () => {
      observer.disconnect()
      image.removeEventListener("load", sample)
    }
  }, [src, failed])

  const Title = preview ? "p" : "h1"
  if (failed)
    return preview ? (
      <p>Banner unavailable.</p>
    ) : (
      <h1 className="workspace-title wrap-anywhere">{name}</h1>
    )
  return (
    <div
      className={`relative isolate flex w-full items-end overflow-hidden bg-zinc-900 ${preview ? "min-h-24 rounded-xl p-4" : "min-h-[clamp(10rem,21cqw,18rem)] rounded-3xl p-5 @xl:px-9 @xl:py-7"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Private images require the viewer's session cookie. */}
      <img
        ref={photo}
        src={src}
        alt=""
        onError={() => setFailed(true)}
        className="absolute inset-0 size-full object-cover"
      />
      {/* Stagger the masks so the blur radius builds gradually behind the title. */}
      {[1, 2, 4, 8, 12].map((radius, index) => {
        const start = 32 + index * 12
        const mask = `linear-gradient(transparent ${start}%, black ${start + 20}%)`
        const blur = `blur(${preview ? radius / 2 : radius}px)`
        return (
          <div
            key={radius}
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[inherit]"
            style={{
              WebkitBackdropFilter: blur,
              backdropFilter: blur,
              WebkitMaskImage: mask,
              maskImage: mask,
            }}
          />
        )
      })}
      <Title
        ref={title}
        className={`relative min-w-0 wrap-anywhere font-semibold leading-tight ${preview ? "text-xl" : "text-3xl @xl:text-5xl"} ${dark ? "text-black" : "text-white"}`}
      >
        {name}
      </Title>
    </div>
  )
}
