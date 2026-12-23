import assert from "node:assert/strict"
import test from "node:test"
import sharp from "sharp"
import { cropIdentityImage } from "../lib/server/crop-identity-image"

test("icon crop saves only the selected pixels, including transparency", async () => {
  const bytes = await sharp(Buffer.from([255, 0, 0, 255, 0, 255, 0, 128]), {
    raw: { width: 2, height: 1, channels: 4 },
  })
    .png()
    .toBuffer()
  const image = { bytes, contentType: "image/png" }
  const crop = (x: number) =>
    cropIdentityImage(
      image,
      JSON.stringify({ x, y: 0, width: 1, height: 1 }),
      false,
    )
  const result = await crop(1)
  assert.deepEqual(
    [...(await sharp(result.bytes).raw().toBuffer())],
    [0, 255, 0, 128],
  )
  for (const x of [-1, 0.5, 2]) await assert.rejects(crop(x))
})

test("banner crops follow the displayed orientation of phone photos", async () => {
  const bytes = await sharp({
    create: { width: 40, height: 200, channels: 3, background: "red" },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer()
  const result = await cropIdentityImage(
    { bytes, contentType: "image/jpeg" },
    JSON.stringify({ x: 10, y: 0, width: 190, height: 40 }),
    true,
  )
  const metadata = await sharp(result.bytes).metadata()
  assert.deepEqual([metadata.width, metadata.height], [190, 40])
})

test("animated icons keep both frames", async () => {
  const bytes = await sharp(
    Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 0]),
    { raw: { width: 2, height: 2, pageHeight: 1, channels: 3 } },
  )
    .gif({ delay: [100, 100] })
    .toBuffer()
  const result = await cropIdentityImage(
    { bytes, contentType: "image/gif" },
    JSON.stringify({ x: 1, y: 0, width: 1, height: 1 }),
    false,
  )
  assert.equal((await sharp(result.bytes).metadata()).pages, 2)
})
