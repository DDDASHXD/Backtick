import sharp from "sharp"
import type { ParsedImage } from "./image-storage"

export async function cropIdentityImage(
  image: ParsedImage,
  selection: string,
  banner: boolean,
): Promise<ParsedImage> {
  const { x, y, width, height } = JSON.parse(selection)
  if (
    ![x, y, width, height].every(Number.isSafeInteger) ||
    x < 0 ||
    y < 0 ||
    width < 1 ||
    height < 1
  )
    throw new Error("Invalid crop bounds")

  const source = sharp(image.bytes, {
    animated: true,
    limitInputPixels: 64_000_000,
  })
  const metadata = await source.metadata()
  const { width: w, height: h } = metadata.autoOrient
  const frameHeight = metadata.pageHeight ?? h
  if (x + width > w || y + height > frameHeight)
    throw new Error("Crop exceeds image bounds")

  const bytes = await source
    .autoOrient()
    .extract({ left: x, top: y, width, height })
    .resize({ width: banner ? 2560 : 1024, withoutEnlargement: true })
    .toBuffer()
  return { bytes, contentType: image.contentType }
}
