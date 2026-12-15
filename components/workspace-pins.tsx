"use client"

import * as React from "react"
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { PinIcon, PinOffIcon } from "@hugeicons/core-free-icons"
import { toast } from "sonner"
import type { MenuAction } from "@/components/action-context-menu"
import { changePins, type PinChange } from "@/lib/pins"
import { updatePins } from "@/lib/server/pins"

type Pins = Record<string, string[]>
const PinContext = React.createContext<{ pins: Pins; change: (change: PinChange) => void } | null>(
  null,
)

export function PinProvider({
  slug,
  saved,
  children,
}: {
  slug: string
  saved: Pins
  children: React.ReactNode
}) {
  const [pins, apply] = React.useOptimistic(saved, (current, change: PinChange) => ({
    ...current,
    [change.scope]: changePins(current[change.scope] ?? [], change),
  }))
  const change = (operation: PinChange) => {
    React.startTransition(async () => {
      apply(operation)
      if (!(await updatePins(slug, operation).catch(() => false)))
        toast.error("Could not save pins.")
    })
  }
  return <PinContext.Provider value={{ pins, change }}>{children}</PinContext.Provider>
}

export function usePins() {
  const context = React.useContext(PinContext)
  const pins = context?.pins ?? {}
  function item(scope: string, id: string, name: string): MenuAction {
    const pinned = pins[scope]?.includes(id)
    return {
      label: pinned ? `Unpin from ${name}` : `Pin to ${name}`,
      icon: pinned ? PinOffIcon : PinIcon,
      onSelect: () => context?.change({ scope, id, action: pinned ? "remove" : "add" }),
    }
  }
  return {
    pins,
    folderPins: (id: string) => [item("sidebar", `folder:${id}`, "sidebar")],
    notePins: (id: string, folderId: string | null) => [
      ...(folderId ? [item(folderId, id, "folder")] : []),
      item("home", id, "Home"),
      item("sidebar", id, "sidebar"),
    ],
  }
}

export function PinList({
  scope,
  ids,
  children,
}: {
  scope: string
  ids: string[]
  children: React.ReactNode
}) {
  const context = React.useContext(PinContext)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  return (
    <DndContext
      id={React.useId()}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id) {
          context?.change({ scope, id: String(active.id), target: String(over.id), action: "move" })
        }
      }}
    >
      <SortableContext items={ids}>{children}</SortableContext>
    </DndContext>
  )
}

export function SortablePin({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: React.ReactNode
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-label={`Reorder ${label}`}
      className="relative grid min-w-0 select-none"
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      onDragStart={(event) => event.preventDefault()}
      onMouseDown={(event) => {
        if (!(event.target as Element).closest("button")) listeners?.onMouseDown(event)
      }}
    >
      {children}
    </div>
  )
}
