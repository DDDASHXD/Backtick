"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { isThemePreference, type ThemePreference } from "@/lib/appearance"
import { cn } from "@/lib/utils"

export const themeLabels = {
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

const ThemePreview = ({ theme }: { theme: ThemePreference }) => {
  const dark = theme === "dark"
  const split = theme === "system" || theme === "inherit"
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative block w-full overflow-hidden rounded-md border border-black/10 p-2 text-[#252525] dark:border-white/15",
        dark ? "bg-[#101010] text-[#c8c8c8]" : "bg-[#f3f3f3]",
        split && "bg-linear-to-r from-[#f3f3f3] from-50% to-[#141414] to-50%"
      )}
    >
      <span className="mb-1.5 flex gap-0.5">
        <span className="size-1 rounded-full bg-[#f28d81]" />
        <span className="size-1 rounded-full bg-[#dfb872]" />
        <span className="size-1 rounded-full bg-[#7bb995]" />
      </span>
      <span className="grid h-8 grid-cols-[2fr_5fr] gap-1">
        <span
          className={cn(
            "grid content-start gap-1 rounded-xs p-1",
            dark ? "bg-white/10" : "bg-black/10"
          )}
        >
          <span className="h-px bg-current opacity-30" />
          <span className="h-px w-3/4 bg-current opacity-25" />
          <span className="h-px bg-current opacity-20" />
        </span>
        <span
          className={cn(
            "rounded-xs",
            dark || split ? "bg-white/15" : "bg-white"
          )}
        />
      </span>
    </span>
  )
}

export const ThemeOptions = ({
  value,
  onChange,
  inheritedLabel,
  disabled,
}: {
  value: ThemePreference
  onChange: (value: ThemePreference) => void
  inheritedLabel?: string
  disabled?: boolean
}) => {
  const choices: ThemePreference[] = inheritedLabel
    ? ["inherit", "system", "light", "dark"]
    : ["system", "light", "dark"]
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
          inheritedLabel
            ? "@md/settings:grid-cols-4"
            : "@sm/settings:grid-cols-3"
        )}
      >
        {choices.map((choice) => (
          <TabsTrigger
            key={choice}
            value={choice}
            disabled={disabled}
            className="h-full min-w-0 flex-col items-stretch justify-start gap-2 p-1.5 text-start text-xs whitespace-normal data-active:border-brand-accent dark:data-active:border-brand-accent"
          >
            <ThemePreview theme={choice} />
            <span className="px-0.5 pb-0.5">{themeLabels[choice]}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {choices.map((choice) => (
        <TabsContent
          key={choice}
          value={choice}
          className="text-sm text-muted-foreground"
        >
          {choice === "inherit"
            ? `Use the theme set by your administrator: ${inheritedLabel}.`
            : descriptions[choice]}
        </TabsContent>
      ))}
    </Tabs>
  )
}
