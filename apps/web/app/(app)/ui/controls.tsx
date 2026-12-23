"use client"

import * as React from "react"
import * as UI from "@/lib/plugins/host-ui"

export function Controls() {
  const [layout, setLayout] = React.useState("grid")
  const [pinned, pin] = React.useState(false)
  const [message, setMessage] = React.useState("")
  const [recipient, setRecipient] = React.useState(UI.emptyInviteRecipient)
  return (
    <UI.SettingsPage
      title="Controls"
      description="Try the smaller components used inside menus, forms, and document views."
    >
      <UI.SettingsGroup title="Inputs">
        <UI.SettingsRow title="Select" htmlFor="layout">
          <UI.Select
            value={layout}
            onValueChange={(v) => {
              if (v) setLayout(v)
            }}
          >
            <UI.SelectTrigger id="layout">
              <UI.SelectValue />
            </UI.SelectTrigger>
            <UI.SelectContent>
              <UI.SelectGroup>
                <UI.SelectLabel>Layout</UI.SelectLabel>
                <UI.SelectItem value="grid">Grid</UI.SelectItem>
                <UI.SelectItem value="list">List</UI.SelectItem>
              </UI.SelectGroup>
            </UI.SelectContent>
          </UI.Select>
        </UI.SettingsRow>
        <UI.SettingsRow title="Toggles">
          <div className="flex flex-wrap gap-3">
            <UI.ToggleGroup
              aria-label="Layout"
              value={[layout]}
              onValueChange={([v]) => {
                if (v) setLayout(v)
              }}
              variant="outline"
            >
              <UI.ToggleGroupItem value="grid" aria-label="Grid">
                <UI.Icon name="grid" />
              </UI.ToggleGroupItem>
              <UI.ToggleGroupItem value="list" aria-label="List">
                <UI.Icon name="list" />
              </UI.ToggleGroupItem>
            </UI.ToggleGroup>
            <UI.Toggle pressed={pinned} onPressedChange={pin}>
              <UI.Icon name="pin" />
              Pin
            </UI.Toggle>
          </div>
        </UI.SettingsRow>
        <UI.SettingsRow
          title="Menu"
          description="Shares the layout and pin state above."
        >
          <UI.DropdownMenu>
            <UI.DropdownMenuTrigger render={<UI.Button variant="outline" />}>
              View options
              <UI.Icon name="down" />
            </UI.DropdownMenuTrigger>
            <UI.DropdownMenuContent>
              <UI.DropdownMenuGroup>
                <UI.DropdownMenuLabel>Layout</UI.DropdownMenuLabel>
                <UI.DropdownMenuRadioGroup
                  value={layout}
                  onValueChange={setLayout}
                >
                  <UI.DropdownMenuRadioItem value="grid">
                    Grid
                  </UI.DropdownMenuRadioItem>
                  <UI.DropdownMenuRadioItem value="list">
                    List
                  </UI.DropdownMenuRadioItem>
                </UI.DropdownMenuRadioGroup>
              </UI.DropdownMenuGroup>
              <UI.DropdownMenuSeparator />
              <UI.DropdownMenuCheckboxItem
                checked={pinned}
                onCheckedChange={pin}
              >
                Pinned
              </UI.DropdownMenuCheckboxItem>
              <UI.ActionMenuItems
                actions={[
                  {
                    label: "Reset",
                    separatorBefore: true,
                    onSelect: () => {
                      setLayout("grid")
                      pin(false)
                    },
                  },
                ]}
              />
            </UI.DropdownMenuContent>
          </UI.DropdownMenu>
        </UI.SettingsRow>
        <UI.SettingsRow title="Input group" htmlFor="message">
          <UI.InputGroup>
            <UI.InputGroupTextarea
              id="message"
              maxLength={200}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Write a comment"
            />
            <UI.InputGroupAddon align="block-end">
              <UI.InputGroupText>{message.length}/200</UI.InputGroupText>
              <UI.InputGroupButton
                className="ms-auto"
                onClick={() => setMessage("")}
                disabled={!message}
              >
                Clear
              </UI.InputGroupButton>
            </UI.InputGroupAddon>
          </UI.InputGroup>
        </UI.SettingsRow>
        <UI.SettingsRow title="Text area" htmlFor="body">
          <UI.Textarea id="body" placeholder="Plain text" />
        </UI.SettingsRow>
        <UI.SettingsRow
          title="Person picker"
          description="Search for Alex."
          htmlFor="person"
        >
          <UI.PersonPicker
            id="person"
            disabled={false}
            slug={null}
            value={recipient}
            onChange={setRecipient}
            searchUsers={search}
          />
        </UI.SettingsRow>
      </UI.SettingsGroup>
      <UI.Frame>
        <UI.FrameHeader>
          <UI.FrameTitle>Identity</UI.FrameTitle>
          <UI.FrameDescription>
            Workspace and collaborator examples
          </UI.FrameDescription>
        </UI.FrameHeader>
        <UI.FramePanel>
          <div className="flex flex-wrap items-center gap-4">
            <UI.IdentityAvatar
              name="Backtick"
              kind="workspace"
              imageUrl="/backtick-192.png"
            />
            <UI.AvatarGroup>
              <UI.Avatar>
                <UI.AvatarFallback>AC</UI.AvatarFallback>
                <UI.AvatarBadge />
              </UI.Avatar>
              <UI.Avatar>
                <UI.AvatarFallback>SR</UI.AvatarFallback>
              </UI.Avatar>
              <UI.AvatarGroupCount>+3</UI.AvatarGroupCount>
            </UI.AvatarGroup>
            <UI.CollabPresence
              local={{
                id: "demo",
                name: "Sample",
                color: "var(--brand-accent)",
                avatarUrl: "/backtick-192.png",
              }}
              peers={[
                {
                  id: "mcp",
                  name: "Assistant",
                  color: "var(--sidebar-border)",
                },
              ]}
            />
          </div>
        </UI.FramePanel>
        <UI.FrameFooter>Sample accounts</UI.FrameFooter>
      </UI.Frame>
      <UI.SettingsGroup title="Scrolling and separators">
        <UI.ScrollArea className="h-36">
          <div className="grid gap-2 pe-4">
            {Object.keys(UI.icons).map((name) => (
              <React.Fragment key={name}>
                <span className="text-sm">{name}</span>
                <UI.Separator />
              </React.Fragment>
            ))}
          </div>
        </UI.ScrollArea>
      </UI.SettingsGroup>
    </UI.SettingsPage>
  )
}

async function search(_: string | null, query: string) {
  return [{ id: "alex", name: "Alex Chen", email: "alex@example.com" }].filter(
    (person) =>
      (person.name + " " + person.email)
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
}
