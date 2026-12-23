export const pushTopics = {
  mentions: "Mentions",
  reminders: "To-do reminders",
  invitations: "Invitations",
  created: "New notes and folders",
  renamed: "Renames",
  moved: "Moves",
  trashed: "Moved to trash",
  restored: "Restored from trash",
}
export type PushTopic = keyof typeof pushTopics
export type DevicePush = {
  endpoint: string
  keys: { auth: string; p256dh: string }
  topics: PushTopic[]
}
