"use client"

import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox"
import {
  ArrowDown01Icon,
  Cancel01Icon,
  SearchIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { cn } from "cn"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"

const Combobox = ComboboxPrimitive.Root

const ComboboxInput = ({
  clearable = true,
  className,
  ...props
}: ComboboxPrimitive.Input.Props & { clearable?: boolean }) => (
  <InputGroup className={cn("gap-1", className)}>
    <InputGroupAddon>
      <HugeiconsIcon icon={SearchIcon} aria-hidden="true" />
    </InputGroupAddon>
    <ComboboxPrimitive.Input render={<InputGroupInput />} {...props} />
    <InputGroupAddon align="inline-end">
      {clearable && (
        <ComboboxPrimitive.Clear
          aria-label="Clear recipient"
          data-slot="combobox-clear"
          render={<InputGroupButton size="icon-xs" />}
        >
          <HugeiconsIcon icon={Cancel01Icon} aria-hidden="true" />
        </ComboboxPrimitive.Clear>
      )}
      <ComboboxPrimitive.Trigger
        aria-label="Toggle suggestions"
        className="group-has-data-[slot=combobox-clear]/input-group:hidden"
        render={<InputGroupButton size="icon-xs" />}
      >
        <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
      </ComboboxPrimitive.Trigger>
    </InputGroupAddon>
  </InputGroup>
)

const ComboboxContent = ({
  anchor,
  className,
  ...props
}: ComboboxPrimitive.Popup.Props &
  Pick<ComboboxPrimitive.Positioner.Props, "anchor">) => (
  <ComboboxPrimitive.Portal>
    <ComboboxPrimitive.Positioner
      anchor={anchor}
      sideOffset={6}
      align="start"
      className="isolate z-50"
    >
      <ComboboxPrimitive.Popup
        data-slot="combobox-content"
        className={cn(
          "flex max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) flex-col overflow-hidden rounded-xl border popup-surface text-popover-foreground shadow-lg outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95",
          className
        )}
        {...props}
      />
    </ComboboxPrimitive.Positioner>
  </ComboboxPrimitive.Portal>
)

const ComboboxList = ({
  className,
  ...props
}: ComboboxPrimitive.List.Props) => (
  <ComboboxPrimitive.List
    data-slot="combobox-list"
    className={cn(
      "min-h-0 max-h-64 scroll-py-1 overflow-y-auto overscroll-contain p-1 data-empty:p-0",
      className
    )}
    {...props}
  />
)

const ComboboxItem = ({
  className,
  children,
  ...props
}: ComboboxPrimitive.Item.Props) => (
  <ComboboxPrimitive.Item
    data-slot="combobox-item"
    className={cn(
      "flex min-w-0 cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground",
      className
    )}
    {...props}
  >
    {children}
    <ComboboxPrimitive.ItemIndicator className="ml-auto shrink-0">
      <HugeiconsIcon icon={Tick02Icon} aria-hidden="true" className="size-4" />
    </ComboboxPrimitive.ItemIndicator>
  </ComboboxPrimitive.Item>
)

const ComboboxEmpty = ComboboxPrimitive.Empty

export {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
}
