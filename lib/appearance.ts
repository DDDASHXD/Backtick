export const themeModes = ["system", "light", "dark"] as const
export type ThemeMode = (typeof themeModes)[number]
export type ThemePreference = ThemeMode | "inherit"

export type InstanceAppearance = {
  defaultMode: ThemeMode
  brandColor: string | null
}

export const brandPresets = [
  { label: "Blue", color: "#2563EB" },
  { label: "Violet", color: "#7D52F4" },
  { label: "Lime", color: "#A3E635" },
  { label: "Teal", color: "#0D9488" },
  { label: "Orange", color: "#EA580C" },
  { label: "Rose", color: "#E11D48" },
] as const

export const isThemeMode = (value: unknown): value is ThemeMode =>
  value === "system" || value === "light" || value === "dark"

export const isThemePreference = (value: unknown): value is ThemePreference =>
  value === "inherit" || isThemeMode(value)

export const normalizeBrandColor = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  const color = value.trim()
  return /^#[0-9a-f]{6}$/i.test(color) ? color.toUpperCase() : null
}

export const resolveInstanceAppearance = (
  appearance?: {
    defaultMode?: unknown
    brandColor?: unknown
  } | null
): InstanceAppearance => ({
  defaultMode: isThemeMode(appearance?.defaultMode)
    ? appearance.defaultMode
    : "system",
  brandColor: normalizeBrandColor(appearance?.brandColor),
})

export const resolveThemeMode = (
  preference: unknown,
  defaultMode: ThemeMode
): ThemeMode => (isThemeMode(preference) ? preference : defaultMode)

export const preparePersonalAppearanceUpdate = (
  signedIn: boolean,
  preference: unknown
) => {
  if (!signedIn) return { ok: false as const, error: "Sign in first." }
  if (!isThemePreference(preference))
    return { ok: false as const, error: "Choose an interface theme." }
  return {
    ok: true as const,
    mode: preference === "inherit" ? null : preference,
  }
}

export const prepareInstanceAppearanceUpdate = (
  role: string | undefined,
  defaultMode: unknown,
  brandColor: unknown
) => {
  if (role !== "admin")
    return {
      ok: false as const,
      error: "Only instance admins can change app appearance.",
    }
  if (!isThemeMode(defaultMode))
    return { ok: false as const, error: "Choose a default interface theme." }
  const color = normalizeBrandColor(brandColor)
  if (brandColor !== null && !color) {
    return {
      ok: false as const,
      error: "Enter a six-digit hex color, such as #7D52F4.",
    }
  }
  return { ok: true as const, appearance: { defaultMode, brandColor: color } }
}

const rgb = (hex: string) =>
  [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
const luminance = (hex: string) =>
  rgb(hex).reduce((sum, channel, index) => {
    const value = channel / 255
    const linear =
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    return sum + linear * [0.2126, 0.7152, 0.0722][index]
  }, 0)

export const contrastRatio = (first: string, second: string) => {
  const a = luminance(first) + 0.05
  const b = luminance(second) + 0.05
  return Math.max(a, b) / Math.min(a, b)
}

const contrastingAccent = (
  color: string,
  surface: string,
  endpoint: number
) => {
  if (contrastRatio(color, surface) >= 4.5) return color
  const channels = rgb(color)
  for (let step = 1; step <= 20; step++) {
    const blend =
      "#" +
      channels
        .map((channel) =>
          Math.round(channel + ((endpoint - channel) * step) / 20)
            .toString(16)
            .padStart(2, "0")
        )
        .join("")
    if (contrastRatio(blend, surface) >= 4.5) return blend
  }
  return endpoint === 0 ? "#000000" : "#FFFFFF"
}

// Keep the chosen swatch for solid controls; use contrast-adjusted accents on surfaces.
export const brandVariables = (color: string | null) =>
  color
    ? {
        "--instance-brand": color,
        "--instance-brand-foreground":
          contrastRatio(color, "#000000") >= contrastRatio(color, "#FFFFFF")
            ? "#000000"
            : "#FFFFFF",
        "--instance-brand-on-light": contrastingAccent(color, "#E4E4E4", 0),
        "--instance-brand-on-dark": contrastingAccent(color, "#303030", 255),
      }
    : {}
