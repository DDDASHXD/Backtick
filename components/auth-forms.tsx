"use client"

import { ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import { unstable_rethrow } from "next/navigation"
import * as React from "react"

import { acceptInvite, claimInvite, register, setupAdmin, signIn } from "@/lib/server/mutations"
import { BacktickWordmark } from "@/components/backtick-wordmark"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const Frame = ({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) => (
  <main className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
    <div className="grid w-full max-w-sm gap-5 rounded-2xl border bg-card p-6">
      <div>
        <BacktickWordmark />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">{title}</h1>
      </div>
      {children}
    </div>
  </main>
)

export const SetupForm = () => {
  const [error, setError] = React.useState<string | null>(null)
  return (
    <Frame title="Create the admin">
      <p className="text-sm text-muted-foreground">
        This is the first account. It can manage users and invites.
      </p>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          void setupAdmin(new FormData(event.currentTarget)).then((result) => {
            if (result && !result.ok) setError(result.error)
          })
        }}
      >
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" required />
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" required />
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" required />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit">Create admin</Button>
      </form>
    </Frame>
  )
}

const authLink = (path: string, next?: string) =>
  next ? `${path}?next=${encodeURIComponent(next)}` : path

type AccountProps = {
  next?: string
  registrationAllowed: boolean
}

export const SignInForm = (props: AccountProps) => <AccountForm {...props} registering={false} />

export const RegistrationForm = (props: AccountProps) => <AccountForm {...props} registering />

const fieldStyle =
  "h-11 rounded-xl border-(--settings-field-border) bg-(--settings-field) px-3 dark:bg-(--settings-field)"

const AccountForm = ({
  next,
  registrationAllowed,
  registering,
}: AccountProps & { registering: boolean }) => {
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const [visible, setVisible] = React.useState(false)
  const closed = registering && !registrationAllowed

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending || closed) return
    const data = new FormData(event.currentTarget)
    setError(null)
    startTransition(async () => {
      try {
        const result = await (registering ? register(data) : signIn(data))
        if (result && !result.ok) setError(result.error)
      } catch (error) {
        unstable_rethrow(error)
        setError(registering
          ? "Could not complete registration. Try signing in or submit again."
          : "Could not sign in. Please try again.")
      }
    })
  }

  return (
    <main className="flex min-h-dvh flex-col items-center bg-sidebar px-1 pb-1 sm:justify-center sm:px-6 sm:py-12">
      <header className="workspace-navigation w-full max-w-[28rem] px-5 py-5 text-lg sm:px-1 sm:pt-0">
        <BacktickWordmark />
      </header>
      <section
        aria-labelledby="account-title"
        className="flex w-full max-w-[28rem] flex-1 flex-col rounded-2xl bg-workspace-paper shadow-xl sm:flex-none sm:rounded-3xl"
      >
        <div className="px-5 py-8 sm:p-9">
          <h1 id="account-title" className="text-3xl font-bold">
            {closed ? "Registration is closed" : registering ? "Create an account" : "Sign in"}
          </h1>
          {closed ? (
            <p className="mt-4 text-sm text-muted-foreground">
              You can still create an account using an invitation link.
            </p>
          ) : (
            <form className="mt-8 grid gap-5" method="post" onSubmit={submit}>
              {next ? <input type="hidden" name="next" value={next} /> : null}
              {registering && (
                <div className="grid gap-2.5">
                  <Label htmlFor="name">Name</Label>
                  <Input className={fieldStyle} id="name" name="name" autoComplete="name" maxLength={80} required />
                </div>
              )}
              <div className="grid gap-2.5">
                <Label htmlFor="email">Email</Label>
                <Input className={fieldStyle} id="email" name="email" type="email" autoComplete="username" required />
              </div>
              <div className="grid gap-2.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    className={`${fieldStyle} pr-12`}
                    id="password"
                    name="password"
                    type={visible ? "text" : "password"}
                    autoComplete={registering ? "new-password" : "current-password"}
                    aria-describedby={registering ? "password-hint" : undefined}
                    minLength={registering ? 8 : undefined}
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute inset-y-0 right-0 size-11 rounded-xl text-muted-foreground hover:text-foreground"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => setVisible(!visible)}
                  >
                    <HugeiconsIcon icon={visible ? ViewOffIcon : ViewIcon} className="size-5" />
                  </Button>
                </div>
                {registering && (
                  <p id="password-hint" className="text-sm text-muted-foreground">
                    Use at least 8 characters.
                  </p>
                )}
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button className="mt-1 h-11 rounded-xl font-semibold" type="submit" disabled={pending}>
                {registering
                  ? pending ? "Creating account…" : "Create account"
                  : pending ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          )}
        </div>
        {(registering || registrationAllowed) && (
          <footer className="mt-auto rounded-b-[inherit] border-t bg-workspace-tile px-5 py-5 text-center text-sm text-muted-foreground">
            {registering ? "Already have an account?" : "New to Backtick?"}{" "}
            <Link
              className="inline-block font-semibold text-foreground underline-offset-4 hover:underline"
              href={authLink(registering ? "/sign-in" : "/register", next)}
            >
              {registering ? "Sign in" : "Create an account"}
            </Link>
          </footer>
        )}
      </section>
    </main>
  )
}

export const InviteForm = ({
  token,
  email,
  accountExists,
  signedIn,
  workspaceName,
}: {
  token: string
  email: string | null
  accountExists: boolean
  signedIn: boolean
  workspaceName: string | null
}) => {
  const [error, setError] = React.useState<string | null>(null)
  return (
    <Frame title="Invitation">
      <p className="text-sm text-muted-foreground">
        {!email
          ? "Sign in to the invited account to open this invitation."
          : workspaceName
            ? `Join ${workspaceName} as ${email}.`
            : accountExists
              ? `Accept the invitation for ${email}.`
              : `Create an account for ${email}.`}
      </p>
      {accountExists ? (
        signedIn ? (
          <Button onClick={() => void claimInvite(token).then((result) => result && !result.ok && setError(result.error))}>
            Accept invite
          </Button>
        ) : (
          <a className="underline" href={`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`}>
            Sign in to accept
          </a>
        )
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void acceptInvite(new FormData(event.currentTarget)).then((result) => {
              if (result && !result.ok) setError(result.error)
            })
          }}
        >
          <input type="hidden" name="token" value={token} />
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" required />
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" required />
          <Button type="submit">Create account</Button>
        </form>
      )}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </Frame>
  )
}
