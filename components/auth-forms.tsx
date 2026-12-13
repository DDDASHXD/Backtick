"use client"

import Link from "next/link"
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

export const SignInForm = ({
  next,
  registrationAllowed,
}: {
  next?: string
  registrationAllowed: boolean
}) => {
  const [error, setError] = React.useState<string | null>(null)
  return (
    <Frame title="Sign in">
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          void signIn(new FormData(event.currentTarget)).then((result) => {
            if (result && !result.ok) setError(result.error)
          })
        }}
      >
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" required />
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" required />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit">Sign in</Button>
      </form>
      {registrationAllowed ? (
        <p className="text-sm text-muted-foreground">
          New to Backtick?{" "}
          <Link className="text-primary underline" href={authLink("/register", next)}>
            Create an account
          </Link>
        </p>
      ) : null}
    </Frame>
  )
}

export const RegistrationForm = ({
  next,
  registrationAllowed,
}: {
  next?: string
  registrationAllowed: boolean
}) => {
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  return (
    <Frame title="Create an account">
      {registrationAllowed ? (
        <form
          className="grid gap-3"
          method="post"
          onSubmit={(event) => {
            event.preventDefault()
            if (pending) return
            const formData = new FormData(event.currentTarget)
            setError(null)
            startTransition(async () => {
              try {
                const result = await register(formData)
                if (result && !result.ok) setError(result.error)
              } catch {
                setError("Could not complete registration. Try signing in or submit again.")
              }
            })
          }}
        >
          {next ? <input type="hidden" name="next" value={next} /> : null}
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" autoComplete="name" maxLength={80} required />
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Creating account..." : "Create account"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Registration is closed. You can still create an account using an invitation link.
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link className="text-primary underline" href={authLink("/sign-in", next)}>
          Sign in
        </Link>
      </p>
    </Frame>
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
