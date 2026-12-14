"use client";

import { useState, type FormEvent } from "react";
import { indiaWeddingDateAt } from "@/modules/weddings/dates";
import { WeddingFields, type WeddingFieldValues } from "../../wedding-fields";

export function EditWeddingForm({ id, csrf, version, values }: {
  id: string;
  csrf: string;
  version: number;
  values: WeddingFieldValues;
}) {
  const path = `/weddings/${id}`;
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [needsReload, setNeedsReload] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || needsReload) return;
    setMessage("");

    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title")).trim();
    const brideName = String(fields.get("brideName")).trim();
    const groomName = String(fields.get("groomName")).trim();
    const primaryDate = String(fields.get("primaryDate"));
    const couple = {
      ...(brideName !== values.brideName && { brideName }),
      ...(groomName !== values.groomName && { groomName }),
    };
    const changes = {
      ...(title !== values.title && { title }),
      ...(Object.keys(couple).length > 0 && { couple }),
      ...(primaryDate !== values.primaryDate && { primaryDateAt: indiaWeddingDateAt(primaryDate) }),
    };

    if (!Object.keys(changes).length) {
      window.location.replace(path);
      return;
    }

    setPending(true);
    try {
      const response = await fetch(`/api/v1${path}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "If-Match": `"v${version}"`,
          "X-CSRF-Token": csrf,
        },
        body: JSON.stringify(changes),
      });
      if (response.ok) {
        window.location.replace(`${path}?updated=1`);
        return;
      }
      if (response.status === 401) {
        window.location.assign("/sign-in");
        return;
      }
      const result = await response.json();
      setMessage(result.error?.message ?? "Wedding details could not be saved. Please try again.");
      setNeedsReload(response.status === 412 || response.status === 428);
    } catch {
      setMessage("Wedding details could not be saved. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={save} className="space-y-5 sm:space-y-6" aria-busy={pending}>
      <WeddingFields values={values} />
      {message && <p role="alert" className="text-sm font-semibold text-red-800">{message}</p>}
      {needsReload && (
        <button type="button" onClick={() => window.location.reload()} className="min-h-11 text-sm font-semibold text-teal underline">
          Reload latest details
        </button>
      )}
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <button type="button" disabled={pending} onClick={() => window.location.replace(path)} className="min-h-11 rounded-lg border border-line px-6 text-sm font-semibold text-muted hover:bg-sage disabled:opacity-60">
          Cancel
        </button>
        <button type="submit" disabled={pending || needsReload} className="primary-action min-h-11 px-6 disabled:opacity-60">
          {pending ? "Saving changes…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
