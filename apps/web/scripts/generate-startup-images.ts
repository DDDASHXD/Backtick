// Run with npx tsx scripts/generate-startup-images.ts after changing the logo.
import { mkdir } from "node:fs/promises"
import sharp from "sharp"
import { startupImages } from "../lib/startup-images"

await mkdir("public/startup", { recursive: true })
for (const { width, height, scale, url } of startupImages) {
  const logo = await sharp("public/backtick.svg")
    .resize(120 * scale)
    .png()
    .toBuffer()
  await sharp({ create: { width, height, channels: 3, background: "#000" } })
    .composite([{ input: logo, gravity: "center" }])
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(`public${url}`)
}
