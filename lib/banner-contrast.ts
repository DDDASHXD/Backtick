// Compare black and white contrast at each sample using linear sRGB luminance.
const linear = (byte: number) => {
  const value = byte / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

export const prefersDarkTitle = (rgba: Uint8ClampedArray) => {
  let votes = 0
  for (let i = 0; i < rgba.length; i += 4) {
    const luminance =
      0.2126 * linear(rgba[i]) +
      0.7152 * linear(rgba[i + 1]) +
      0.0722 * linear(rgba[i + 2])
    votes += (luminance + 0.05) / 0.05 > 1.05 / (luminance + 0.05) ? 1 : -1
  }
  return votes > 0
}
