"use client"

import * as React from "react"

import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings-layout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { maxImageUploadMb } from "@/lib/image-upload-limit"
import type { S3SettingsView } from "@/lib/server/s3-config"
import { changeInstanceStorage, saveImageUploadLimit } from "@/lib/server/storage-actions"

const ImageUploadLimitSettings = ({ limitMb }: { limitMb: number }) => {
  const [pending, startTransition] = React.useTransition()
  const [feedback, setFeedback] = React.useState<{ message: string; error?: boolean }>()
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const limit = Number(new FormData(event.currentTarget).get("maxUploadMb"))
        startTransition(async () => {
          setFeedback(undefined)
          try {
            const result = await saveImageUploadLimit(limit)
            setFeedback(
              result.ok
                ? { message: "Upload limit saved." }
                : { message: result.error, error: true }
            )
          } catch {
            setFeedback({
              message: "The upload limit could not be saved. Try again.",
              error: true,
            })
          }
        })
      }}
    >
      <SettingsGroup
        title="Upload limits"
        description="Applies to note images, publication covers, profile icons, and workspace logos."
        footer={
          <div className="flex flex-wrap items-center justify-end gap-3">
            {feedback ? (
              <p
                role={feedback.error ? "alert" : "status"}
                className={
                  feedback.error
                    ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                }
              >
                {feedback.message}
              </p>
            ) : null}
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save limit"}
            </Button>
          </div>
        }
        footerClassName="justify-end"
      >
        <SettingsRow
          title="Maximum file size (MB)"
          htmlFor="max-image-upload"
          description={`Choose a whole number from 1 to ${maxImageUploadMb}.`}
        >
          <Input
            id="max-image-upload"
            name="maxUploadMb"
            type="number"
            defaultValue={limitMb}
            min={1}
            max={maxImageUploadMb}
            step={1}
            required
            disabled={pending}
            className="w-24"
          />
        </SettingsRow>
      </SettingsGroup>
    </form>
  )
}

type StorageOperation = Parameters<typeof changeInstanceStorage>[0]
type StorageFeedback = { message: string; error?: boolean }

const ConnectionFeedback = ({ message, error }: StorageFeedback) => (
  <p
    role={error ? "alert" : "status"}
    className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
  >
    {message}
  </p>
)

const ConnectionForm = ({
  settings,
  pending,
  onSave,
  onTest,
  onCancel,
}: {
  settings: S3SettingsView
  pending: boolean
  onSave: (form: FormData) => void
  onTest: (form: FormData) => void
  onCancel?: () => void
}) => (
  <form
    onSubmit={(event) => {
      event.preventDefault()
      onSave(new FormData(event.currentTarget))
    }}
  >
    <SettingsGroup
      title={onCancel ? "Edit S3 connection" : "Connect S3 storage"}
      description={
        onCancel
          ? "To change the bucket or endpoint, remove this connection and set up a new one."
          : "Use AWS S3 or a compatible service such as Cloudflare R2 or MinIO."
      }
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onCancel}
            >
              Cancel
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={(event) => {
              const form = event.currentTarget.form
              if (form?.reportValidity()) onTest(new FormData(form))
            }}
          >
            Test connection
          </Button>
          <Button type="submit" disabled={pending}>
            {onCancel ? "Save changes" : "Save and enable"}
          </Button>
        </div>
      }
      footerClassName="justify-end"
    >
      <fieldset disabled={pending}>
        <SettingsRow title="Bucket" htmlFor="s3-bucket">
          <Input
            id="s3-bucket"
            name="bucket"
            defaultValue={settings.bucket}
            maxLength={63}
            readOnly={Boolean(onCancel)}
            required
          />
        </SettingsRow>
        <SettingsRow title="Region" htmlFor="s3-region">
          <Input
            id="s3-region"
            name="region"
            defaultValue={settings.region}
            maxLength={64}
            required
          />
        </SettingsRow>
        <SettingsRow
          title="Endpoint"
          htmlFor="s3-endpoint"
          description="Leave blank for AWS S3. For other providers, enter the endpoint origin."
        >
          <Input
            id="s3-endpoint"
            name="endpoint"
            type="url"
            defaultValue={settings.endpoint}
            placeholder="https://..."
            readOnly={Boolean(onCancel)}
          />
        </SettingsRow>
        <SettingsRow
          title="Use path-style URLs"
          htmlFor="s3-path-style"
          description="Enable this if your S3 provider requires it."
        >
          <input
            id="s3-path-style"
            name="pathStyle"
            type="checkbox"
            defaultChecked={settings.pathStyle}
            className="size-4 accent-primary"
          />
        </SettingsRow>
        <SettingsRow
          title="Access key ID"
          htmlFor="s3-access-key"
          description={
            settings.hasSavedCredentials
              ? "Leave all credential fields blank to keep the saved credentials."
              : undefined
          }
        >
          <Input
            id="s3-access-key"
            name="accessKeyId"
            type="password"
            autoComplete="new-password"
            required={!settings.hasSavedCredentials}
          />
        </SettingsRow>
        <SettingsRow title="Secret access key" htmlFor="s3-secret-key">
          <Input
            id="s3-secret-key"
            name="secretAccessKey"
            type="password"
            autoComplete="new-password"
            required={!settings.hasSavedCredentials}
          />
        </SettingsRow>
        <SettingsRow
          title="Session token"
          htmlFor="s3-session-token"
          description="Only needed for temporary credentials."
        >
          <Input
            id="s3-session-token"
            name="sessionToken"
            type="password"
            autoComplete="new-password"
          />
        </SettingsRow>
      </fieldset>
    </SettingsGroup>
  </form>
)

const ConnectionSummary = ({
  settings,
  pending,
  onTest,
  onEdit,
  onToggle,
  onRemove,
}: {
  settings: S3SettingsView
  pending: boolean
  onTest: () => void
  onEdit: () => void
  onToggle: () => void
  onRemove: () => void
}) => {
  const managed = settings.source === "environment"
  const actions =
    settings.bucket || !managed ? (
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={onTest}>
          Test connection
        </Button>
        {!managed ? (
          <>
            <Button type="button" variant="outline" disabled={pending} onClick={onEdit}>
              Edit
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={onToggle}>
              {settings.enabled ? "Disable" : "Enable"}
            </Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={onRemove}>
              Remove
            </Button>
          </>
        ) : null}
      </div>
    ) : undefined

  return (
    <SettingsGroup
      title="S3 connection"
      description={
        managed
          ? "Managed by environment variables. Change those variables to edit or disable this connection."
          : "Images already stored in S3 stay there when new S3 uploads are disabled."
      }
      footer={actions}
      footerClassName="justify-start"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={settings.error ? "destructive" : settings.enabled ? "default" : "secondary"}>
            {settings.error ? "Needs attention" : settings.enabled ? "Enabled" : "Disabled"}
          </Badge>
          <p className="text-sm text-muted-foreground">
            {settings.error
              ? "Check the connection settings before uploading."
              : settings.enabled
                ? "New images use this connection."
                : "New note images use local storage."}
          </p>
        </div>
        {settings.bucket ? (
          <dl className="grid gap-3 text-sm @sm/settings:grid-cols-2">
            {[
              ["Bucket", settings.bucket],
              ["Region", settings.region],
              ["Endpoint", settings.endpoint || "AWS S3"],
              ["URL style", settings.pathStyle ? "Path-style" : "Virtual-hosted"],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="font-medium">{label}</dt>
                <dd className="wrap-anywhere text-muted-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {settings.error ? <ConnectionFeedback message={settings.error} error /> : null}
      </div>
    </SettingsGroup>
  )
}

export const StorageSettings = ({ settings, limitMb }: { settings: S3SettingsView; limitMb: number }) => {
  const [pending, startTransition] = React.useTransition()
  const [feedback, setFeedback] = React.useState<StorageFeedback>()
  const [editing, setEditing] = React.useState(false)
  const [confirmRemove, setConfirmRemove] = React.useState(false)
  const cancelRemove = React.useRef<HTMLButtonElement>(null)
  const saved = settings.revision !== null
  const showSummary = settings.source === "environment" || (saved && !editing)

  const run = (operation: StorageOperation, data = new FormData()) => {
    if (pending) return
    if (settings.revision !== null) data.set("revision", settings.revision)
    setFeedback(undefined)
    startTransition(async () => {
      try {
        const result = await changeInstanceStorage(operation, data)
        if (!result.ok) {
          setFeedback({ message: result.error, error: true })
          return
        }
        if (operation === "save" || operation === "remove") setEditing(false)
        if (operation === "remove") setConfirmRemove(false)
        const messages = {
          test: "Connection test passed.",
          "test-saved": "Connection test passed.",
          save: saved ? "S3 connection updated." : "S3 storage enabled.",
          enable: "S3 storage enabled.",
          disable: "New note uploads will use local storage.",
          remove: "S3 connection removed. New note uploads will use local storage.",
        }
        setFeedback({ message: messages[operation] })
      } catch {
        setFeedback({
          message: "The storage action could not be completed. Try again.",
          error: true,
        })
      }
    })
  }

  return (
    <SettingsPage title="Storage" description="Connect a private S3 or S3-compatible bucket for images.">
      <ImageUploadLimitSettings limitMb={limitMb} />
      {showSummary ? (
        <ConnectionSummary
          settings={settings}
          pending={pending}
          onTest={() => run("test-saved")}
          onEdit={() => {
            setFeedback(undefined)
            setEditing(true)
          }}
          onToggle={() => run(settings.enabled ? "disable" : "enable")}
          onRemove={() => {
            setFeedback(undefined)
            setConfirmRemove(true)
          }}
        />
      ) : (
        <ConnectionForm
          key={settings.revision ?? "setup"}
          settings={settings}
          pending={pending}
          onSave={(form) => run("save", form)}
          onTest={(form) => run("test", form)}
          onCancel={saved ? () => {
            setEditing(false)
            setFeedback(undefined)
          } : undefined}
        />
      )}
      {!confirmRemove && feedback && <ConnectionFeedback {...feedback} />}
      <Dialog
        open={confirmRemove}
        onOpenChange={(open) => {
          if (!pending) {
            setConfirmRemove(open)
            if (!open) setFeedback(undefined)
          }
        }}
      >
        <DialogContent initialFocus={cancelRemove} showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Remove S3 connection?</DialogTitle>
            <DialogDescription>
              New note uploads will use local storage. Backtick keeps the encrypted connection
              details to serve existing images. No images will be deleted from the bucket.
            </DialogDescription>
          </DialogHeader>
          {feedback && <ConnectionFeedback {...feedback} />}
          <DialogFooter>
            <Button
              ref={cancelRemove}
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setConfirmRemove(false)
                setFeedback(undefined)
              }}
            >
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={() => run("remove")}>
              {pending ? "Removing..." : "Remove connection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsPage>
  )
}
