"use client"

import * as React from "react"

import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip"

export const SidebarRailTooltip = ({
  label,
  children,
}: {
  label: string
  children: React.ReactElement
}) => (
  <Tooltip>
    <TooltipTrigger delay={350} render={children} />
    <TooltipContent side="inline-end">{label}</TooltipContent>
  </Tooltip>
)
