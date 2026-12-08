import {
  ArrowDown01Icon,
  GridViewIcon,
  ListViewIcon,
  SortByDown01Icon,
  SortByUp01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  groupingOptions,
  groupOrderOptions,
  noteSortOptions,
  type SortDirection,
  type WorkspaceNotePreferences,
} from "@/lib/workspace-notes"

const directionTabs = [
  ["desc", "Descending", SortByDown01Icon],
  ["asc", "Ascending", SortByUp01Icon],
] as const

const layoutTabs = [
  ["grid", "Grid view", GridViewIcon],
  ["list", "List view", ListViewIcon],
] as const

const IconTabs = <Value extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string
  options: readonly (readonly [Value, string, React.ComponentProps<typeof HugeiconsIcon>["icon"]])[]
  value: Value
  onChange: (value: Value) => void
  disabled?: boolean
}) => (
  <Tabs
    value={value}
    onValueChange={(next) => {
      const option = options.find(([key]) => key === next)
      if (!disabled && option) onChange(option[0])
    }}
  >
    <TabsList aria-label={label} activateOnFocus>
      {options.map(([key, title, icon]) => (
        <TabsTrigger key={key} value={key} aria-label={title} title={title} disabled={disabled}>
          <HugeiconsIcon icon={icon} aria-hidden="true" />
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
)

const OptionSelect = <Value extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string
  options: readonly (readonly [Value, string])[]
  value: Value
  onChange: (value: Value) => void
  disabled?: boolean
}) => {
  const id = React.useId()
  const items = options.map(([value, label]) => ({ value, label }))
  return (
    <>
      <Label htmlFor={id} className="self-center font-normal text-muted-foreground">
        {label}
      </Label>
      <Select<Value>
        items={items}
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          if (next !== null) onChange(next)
        }}
      >
        <SelectTrigger id={id} className="w-full min-w-0">
          <SelectValue className="min-w-0">
            <span className="truncate">{items.find((item) => item.value === value)?.label}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          {items.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  )
}

export const WorkspaceViewOptions = ({
  preferences,
  onChange,
}: {
  preferences: WorkspaceNotePreferences
  onChange: (changes: Partial<WorkspaceNotePreferences>) => void
}) => {
  const { layout, grouping, groupOrder, groupDirection, sortBy, sortDirection } = preferences
  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <IconTabs
        label="Workspace layout"
        options={layoutTabs}
        value={layout}
        onChange={(layout) => onChange({ layout })}
      />
      <Popover>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              className="size-8 bg-transparent p-0 @sm/toolbar:w-auto @sm/toolbar:px-2.5"
            />
          }
          aria-label="Sort and group notes"
          title="Sort and group notes"
        >
          <HugeiconsIcon icon={sortDirection === "asc" ? SortByUp01Icon : SortByDown01Icon} aria-hidden="true" />
          <span className="hidden @sm/toolbar:inline">
            {noteSortOptions.find(([value]) => value === sortBy)?.[1]}
          </span>
          <HugeiconsIcon icon={ArrowDown01Icon} className="hidden size-3 @sm/toolbar:block" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={8}
          className="w-88 max-w-(--available-width) gap-3 p-3"
        >
          <PopoverTitle>Sort and group notes</PopoverTitle>
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3">
            <OptionSelect
              label="Group by"
              options={groupingOptions}
              value={grouping}
              onChange={(value) => onChange({ grouping: value })}
            />
            <div />
            <OptionSelect
              label="Group order"
              options={groupOrderOptions}
              value={groupOrder}
              disabled={grouping === "none"}
              onChange={(value) =>
                onChange({ groupOrder: value, groupDirection: value === "name" ? "asc" : "desc" })
              }
            />
            <IconTabs<SortDirection>
              label="Group order direction"
              options={directionTabs}
              value={groupDirection}
              disabled={grouping === "none"}
              onChange={(value) => onChange({ groupDirection: value })}
            />
            <div className="col-span-full border-t" />
            <OptionSelect
              label="Sorting by"
              options={noteSortOptions}
              value={sortBy}
              onChange={(value) =>
                onChange({ sortBy: value, sortDirection: value === "title" ? "asc" : "desc" })
              }
            />
            <IconTabs<SortDirection>
              label="Note sorting direction"
              options={directionTabs}
              value={sortDirection}
              onChange={(value) => onChange({ sortDirection: value })}
            />
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
