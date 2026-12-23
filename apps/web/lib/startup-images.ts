// Portrait dimensions in CSS pixels, followed by the device pixel ratio.
const displays = [
  [320, 568, 2],
  [375, 667, 2],
  [414, 736, 3],
  [375, 812, 3],
  [390, 844, 3],
  [393, 852, 3],
  [402, 874, 3],
  [414, 896, 2],
  [414, 896, 3],
  [420, 912, 3],
  [428, 926, 3],
  [430, 932, 3],
  [440, 956, 3],
  [744, 1133, 2],
  [768, 1024, 2],
  [810, 1080, 2],
  [820, 1180, 2],
  [834, 1112, 2],
  [834, 1194, 2],
  [834, 1210, 2],
  [1024, 1366, 2],
  [1032, 1376, 2],
] as const

export const startupImages = displays.flatMap(([w, h, scale]) =>
  ["portrait", "landscape"].map((orientation) => {
    const width = (orientation === "portrait" ? w : h) * scale
    const height = (orientation === "portrait" ? h : w) * scale
    return {
      width,
      height,
      scale,
      url: `/startup/${width}x${height}.png`,
      media: `screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: ${orientation})`,
    }
  })
)
