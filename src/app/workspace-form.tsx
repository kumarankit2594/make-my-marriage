"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";

const mutations = {
  signIn: { endpoint: "/api/v1/auth/login", label: "Sign in", pending: "Signing in…" },
  create: { endpoint: "/api/v1/weddings", label: "Create Wedding", pending: "Creating wedding…" },
  signOut: { endpoint: "/api/v1/auth/logout", label: "Sign out", pending: "Signing out…" },
} as const;

export function WorkspaceForm({ kind, csrf, children, submitClassName, submitIcon }: {
  kind: keyof typeof mutations;
  csrf?: string;
  children?: ReactNode;
  submitClassName?: string;
  submitIcon?: ReactNode;
}) {
  const previousCreate = useRef<{ body: string; requestId: string }>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const mutation = mutations[kind];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage("");
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const body = JSON.stringify(kind === "signIn" ? { ...fields, createIfMissing: true } : fields);

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (csrf) headers["X-CSRF-Token"] = csrf;
      if (kind === "create") {
        if (previousCreate.current?.body !== body) {
          previousCreate.current = { body, requestId: crypto.randomUUID() };
        }
        headers["Idempotency-Key"] = previousCreate.current.requestId;
      }
      const response = await fetch(mutation.endpoint, {
        method: "POST",
        headers,
        body,
      });
      if (response.status === 401 && kind !== "signIn") {
        window.location.assign("/sign-in");
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error?.message ?? "Please try again.");
        return;
      }
      if (kind === "create" && typeof result.data?.id === "string" && /^[a-f0-9]{24}$/.test(result.data.id)) {
        window.location.assign(`/weddings/${result.data.id}?created=1`);
      } else {
        window.location.assign(kind === "signOut" ? "/sign-in" : "/weddings");
      }
    } catch {
      setMessage("The request could not be completed. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      {children}
      <button type="submit" disabled={pending} className={`primary-action min-h-11 px-4 disabled:opacity-60 ${submitClassName ?? ""}`}>
        {pending ? mutation.pending : mutation.label}
        {!pending && submitIcon}
      </button>
      {message && <p role="alert" className="text-sm font-semibold text-red-800">{message}</p>}
    </form>
  );
}
