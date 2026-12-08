"use client"

import type * as React from "react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { AppRole } from "@/lib/types"

const roles = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
] satisfies { value: AppRole; label: string }[]

export const SettingsRoleSelect = ({
  id,
  label,
  className,
  ...props
}: Pick<
  React.ComponentProps<typeof Select<AppRole>>,
  "name" | "value" | "disabled" | "onValueChange"
> & {
  id?: string
  label?: string
  className?: string
}) => (
  <Select<AppRole>
    items={roles}
    defaultValue={props.value === undefined ? "member" : undefined}
    {...props}
  >
    <SelectTrigger id={id} aria-label={label} className={className}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent alignItemWithTrigger={false}>
      {roles.map(({ value, label }) => (
        <SelectItem key={value} value={value}>
          {label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
)
