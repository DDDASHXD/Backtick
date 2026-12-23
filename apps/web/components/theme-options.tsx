"use client"

import Image, { type StaticImageData } from "next/image"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import darkPreview from "@/icons/dark.svg"
import lightPreview from "@/icons/light.svg"
import systemPreview from "@/icons/system.svg"
import {
  isThemePreference,
  themeModes,
  type ThemeMode,
  type ThemePreference,
} from "@/lib/appearance"
import { cn } from "@/lib/utils"

const themeLabels = {
  inherit: "Use app default",
  system: "System",
  light: "Light",
  dark: "Dark",
} satisfies Record<ThemePreference, string>

const descriptions = {
  system: "Follow the light or dark setting on this device.",
  light: "Always use the light interface.",
  dark: "Always use the dark interface.",
}

const themePreviews = {
  system: systemPreview,
  light: lightPreview,
  dark: darkPreview,
} satisfies Record<ThemeMode, StaticImageData>

const ThemePreview = ({ theme }: { theme: ThemeMode }) => (
  <span
    className={cn(
      "block w-full rounded-md border border-black/10 px-[10%] py-[7%] dark:border-white/15",
      theme === "dark" ? "bg-[#201f1f]" : "bg-[#fdfcfa]"
    )}
  >
    <Image
      src={themePreviews[theme]}
      alt=""
      className="h-auto w-full"
      unoptimized
    />
  </span>
)

const explicitChoices = themeModes.map((mode) => ({
  value: mode,
  preview: mode,
  description: descriptions[mode],
}))

export const ThemeOptions = ({
  value,
  onChange,
  inheritedMode,
  disabled,
}: {
  value: ThemePreference
  onChange: (value: ThemePreference) => void
  inheritedMode?: ThemeMode
  disabled?: boolean
}) => {
  const choices = inheritedMode
    ? [
        {
          value: "inherit",
          preview: inheritedMode,
          description: `Use the theme set by your administrator: ${themeLabels[inheritedMode]}.`,
        } as const,
        ...explicitChoices,
      ]
    : explicitChoices

  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        if (isThemePreference(next)) onChange(next)
      }}
    >
      <TabsList
        aria-label="Interface theme"
        className={cn(
          "grid h-auto! w-full max-w-2xl grid-cols-2 gap-1",
          inheritedMode
            ? "@md/settings:grid-cols-4"
            : "@sm/settings:grid-cols-3"
        )}
      >
        {choices.map((choice) => (
          <TabsTrigger
            key={choice.value}
            value={choice.value}
            disabled={disabled}
            className="h-full min-w-0 flex-col items-stretch justify-start gap-2 p-1.5 text-start text-xs whitespace-normal data-active:border-brand-accent dark:data-active:border-brand-accent"
          >
            <ThemePreview theme={choice.preview} />
            <span className="px-0.5 pb-0.5">{themeLabels[choice.value]}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {choices.map((choice) => (
        <TabsContent
          key={choice.value}
          value={choice.value}
          className="text-sm text-muted-foreground"
        >
          {choice.description}
        </TabsContent>
      ))}
    </Tabs>
  )
}
