export const defaultImageUploadMb = 5
export const maxImageUploadMb = 50
export const bytesPerMb = 1024 * 1024
export const imageFormOverheadBytes = 64 * 1024

export const isImageUploadLimit = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 1 &&
  value <= maxImageUploadMb

export const imageTooLargeMessage = (limitMb: number) =>
  `Images must be ${limitMb} MB or smaller.`
