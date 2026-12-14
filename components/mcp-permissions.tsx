import { NOTES_WRITE } from "@/lib/mcp/scopes"

export const McpPermissions = ({ write }: { write: boolean }) => (
  <fieldset className="grid gap-2 text-sm">
    <legend className="mb-1 font-medium">Permissions</legend>
    <p className="text-muted-foreground">The app can read notes in selected workspaces.</p>
    <label className="flex cursor-pointer items-start gap-2">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary"
        name="write" value={NOTES_WRITE} defaultChecked={write} />
      Allow writing (create and edit notes, move notes to trash and create folders)
    </label>
  </fieldset>
)
