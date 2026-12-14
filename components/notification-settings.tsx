"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  SettingsPage,
  SettingsGroup,
  SettingsSwitch,
} from "@/components/settings-layout"
import { pushTopics, type PushTopic } from "@/lib/push"
import { useExperimentals } from "./experimentals"
import { saveDevice, saveReminderPreference } from "@/lib/server/push-actions"

const all = Object.keys(pushTopics) as PushTopic[]
export function NotificationSettings({
  remindersEnabled,
  publicKey,
  device,
}: {
  remindersEnabled: boolean
  publicKey: string
  device: { endpoint: string; topics: PushTopic[] } | null
}) {
  const { todos } = useExperimentals()
  const [reminders, setReminders] = useState(remindersEnabled)
  const [reminderError, setReminderError] = useState(false)
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null
  )
  const [topics, setTopics] = useState(device?.topics ?? all)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  useEffect(() => {
    let active = true
    async function prepare() {
      if (!window.isSecureContext)
        return setMessage("Open Backtick over HTTPS to enable notifications.")
      if (!(
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
      ))
        return setMessage("Push notifications are unavailable in this browser.")
      if (Notification.permission === "denied")
        return setMessage(
          "Allow notifications in your browser or device settings, then reload this page."
        )
      await navigator.serviceWorker.register("/sw.js")
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (!active) return
      setRegistration(reg)
      if (
        sub &&
        sub.endpoint === device?.endpoint &&
        Notification.permission === "granted"
      )
        setSubscription(sub)
    }
    prepare().catch(() => {
      if (active)
        setMessage("Could not start notifications. Reload to try again.")
    })
    return () => {
      active = false
    }
  }, [device?.endpoint])

  async function change(enabled: boolean, next = topics) {
    if (!registration || busy) return
    setBusy(true)
    setMessage("")
    try {
      if (!enabled) {
        if (!(await saveDevice(null))) throw new Error()
        setSubscription(null)
        await subscription?.unsubscribe()
        return
      }
      if (
        Notification.permission !== "granted" &&
        (await Notification.requestPermission()) !== "granted"
      ) {
        setMessage(
          "Allow notifications in your browser or device settings to continue."
        )
        return
      }
      const sub =
        subscription ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        }))
      const keys = sub.toJSON().keys
      if (
        !keys ||
        !(await saveDevice({
          endpoint: sub.endpoint,
          keys: { auth: keys.auth, p256dh: keys.p256dh },
          topics: next,
        }))
      )
        throw new Error()
      setTopics(next)
      setSubscription(sub)
    } catch {
      setMessage(
        "Could not update notifications. Check your connection and browser permissions, then try again."
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <SettingsPage
      title="Notifications"
      description="Choose which alerts to receive on this device."
    >
      {todos && (
        <SettingsGroup title="Reminders">
          <SettingsSwitch
            title="To-do reminders"
            description="Receive reminders for cards assigned to you in your inbox. Turning this off also stops reminder pushes on all devices."
            checked={reminders}
            disabled={busy}
            onCheckedChange={async (value) => {
              setBusy(true)
              try {
                const saved = await saveReminderPreference(value)
                if (saved) setReminders(value)
                setReminderError(!saved)
              } catch {
                setReminderError(true)
              } finally {
                setBusy(false)
              }
            }}
          />
          {reminderError && (
            <p role="alert">Could not save your reminder preference.</p>
          )}
        </SettingsGroup>
      )}
      <SettingsGroup
        title="Push notifications"
        description="On iPhone or iPad, use Share → Add to Home Screen in Safari, then open Backtick from the Home Screen."
      >
        <SettingsSwitch
          title="Enable on this device"
          description="Alerts can show workspace and item names on your lock screen. Signing out stops delivery."
          checked={!!subscription}
          disabled={busy || !registration}
          onCheckedChange={(value) => void change(value)}
        />
        {message && (
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            {message}
          </p>
        )}
      </SettingsGroup>
      <SettingsGroup
        title="Push alerts on this device"
        description="Choose which workspace notifications appear on this device."
        footer={
          <Link className="text-sm underline" href="/notifications">
            Open inbox
          </Link>
        }
      >
        {all
          .filter((topic) => topic !== "reminders" || todos)
          .map((topic) => (
            <SettingsSwitch
              key={topic}
              title={pushTopics[topic]}
              checked={
                topics.includes(topic) && (topic !== "reminders" || reminders)
              }
              disabled={
                !subscription || busy || (topic === "reminders" && !reminders)
              }
              onCheckedChange={(value) =>
                void change(
                  true,
                  value ? [...topics, topic] : topics.filter((t) => t !== topic)
                )
              }
            />
          ))}
      </SettingsGroup>
    </SettingsPage>
  )
}
