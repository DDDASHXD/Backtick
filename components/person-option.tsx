import { Avatar, AvatarFallback } from "@/components/ui/avatar"

const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toUpperCase()

export function PersonOption({
  person,
}: {
  person: { name: string; email?: string }
}) {
  return (
    <>
      <Avatar aria-hidden="true">
        <AvatarFallback className="bg-primary/10 text-xs font-medium text-foreground">
          {getInitials(person.name)}
        </AvatarFallback>
      </Avatar>
      <span className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{person.name}</span>
        <span className="truncate text-xs text-muted-foreground">
          {person.email}
        </span>
      </span>
    </>
  )
}
