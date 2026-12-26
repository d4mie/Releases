"use client";

import { useState } from "react";
import { Alert } from "./bits";
import { postJson } from "./post";

export function LoginForm({ mode }: { mode: "setup" | "login" }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const setup = mode === "setup";

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const result = await postJson(setup ? "/api/auth/setup" : "/api/auth/login", {
      name: form.get("name"),
      title: form.get("title"),
      email: form.get("email"),
      password: form.get("password"),
      setupCode: form.get("setupCode"),
    });
    if (!result.ok) {
      setPending(false);
      setError(result.error);
      return;
    }
    window.location.assign("/");
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <Alert message={error} />
      {setup ? (
        <>
          <label className="field">
            <span>Your name</span>
            <input className="input" name="name" autoComplete="name" required />
          </label>
          <label className="field">
            <span>Title on letters</span>
            <input className="input" name="title" defaultValue="Complaints Officer" required />
          </label>
        </>
      ) : null}
      <label className="field">
        <span>Email</span>
        <input className="input" name="email" type="email" autoComplete="username" required />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          className="input"
          name="password"
          type="password"
          autoComplete={setup ? "new-password" : "current-password"}
          minLength={setup ? 10 : 1}
          required
        />
      </label>
      {setup ? (
        <label className="field">
          <span>Setup code</span>
          <input className="input" name="setupCode" type="password" autoComplete="one-time-code" required />
        </label>
      ) : null}
      {setup ? <p className="text-sm text-ink/70">Use the setup code you were sent. Choose your own password, at least 10 characters. This screen closes once the first account exists.</p> : null}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Please wait…" : setup ? "Create the desk sign-in" : "Sign in"}
      </button>
    </form>
  );
}
