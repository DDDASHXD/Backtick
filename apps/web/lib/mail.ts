import nodemailer from "nodemailer"

import { appUrl } from "@/lib/cookie"

export const smtpConfigured = () => Boolean(process.env.SMTP_HOST)

export const inviteLink = (token: string) => `${appUrl()}/invite/${token}`

export const sendInviteEmail = async (to: string, link: string) => {
  if (!smtpConfigured()) return false
  const port = Number(process.env.SMTP_PORT ?? 587)
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: process.env.SMTP_USER
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD,
        }
      : undefined,
  })
  await transporter.sendMail({
    from: process.env.SMTP_FROM ?? "backtick@localhost",
    to,
    subject: "You are invited to Backtick",
    text: `Open this link to join:\n\n${link}\n`,
  })
  return true
}
