"use client";

import * as React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormLabels } from "@/lib/i18n";

/**
 * Posts to the Cloudflare Worker at /api/contact.
 *
 * This is a client component talking to a Worker, not a Next.js Server Action —
 * static export has no server, so Server Actions and API routes are unavailable.
 */
export function ContactForm({ labels }: { labels: FormLabels }) {
  const [status, setStatus] = React.useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");
  const [error, setError] = React.useState<string | null>(null);
  // One message per field, written in the page's language. The browser's own
  // validation bubbles vanish after a moment and speak the browser's language,
  // not the page's, so the form checks itself and says what is wrong in text.
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<Field, string>>
  >({});

  function check(form: HTMLFormElement) {
    const found: Partial<Record<Field, string>> = {};
    const el = (name: Field) =>
      form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
    if (el("name").validity.valueMissing) found.name = labels.nameMissing;
    const email = el("email").validity;
    if (email.valueMissing) found.email = labels.emailMissing;
    else if (email.typeMismatch) found.email = labels.emailInvalid;
    if (el("message").validity.valueMissing)
      found.message = labels.messageMissing;
    return found;
  }

  function clearError(name: Field) {
    if (fieldErrors[name])
      setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  // Ties an input to its error line while there is one.
  const errorProps = (name: Field) =>
    fieldErrors[name]
      ? { "aria-invalid": true, "aria-describedby": `${name}-error` }
      : {};

  const errorLine = (name: Field) =>
    fieldErrors[name] ? (
      <p id={`${name}-error`} className="text-destructive text-sm">
        {fieldErrors[name]}
      </p>
    ) : null;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;

    const found = check(form);
    setFieldErrors(found);
    const first = FIELDS.find((name) => found[name]);
    if (first) {
      (form.elements.namedItem(first) as HTMLElement).focus();
      return;
    }

    setStatus("sending");
    setError(null);

    const data = new FormData(form);

    try {
      const res = await fetch("/api/contact", { method: "POST", body: data });

      /*
       * Only the Worker's own `error` string is ever shown to a visitor.
       * Anything else — a Cloudflare error page, an HTML 404, a network
       * failure — is a message written for us, not for them, so it becomes
       * the generic line instead. Before this guard, a non-JSON response put
       * `Unexpected token 'S', "Server act"... is not valid JSON` on the page
       * under the contact form.
       */
      let json: { ok?: boolean; error?: string } | null = null;
      try {
        json = (await res.json()) as { ok?: boolean; error?: string };
      } catch {
        json = null;
      }

      if (!res.ok || !json?.ok) {
        setStatus("error");
        setError(json?.error ?? labels.genericError);
        return;
      }

      setStatus("sent");
      form.reset();
    } catch {
      // Network-level failure: offline, DNS, CORS. Nothing quotable here.
      setStatus("error");
      setError(labels.genericError);
    }
  }

  if (status === "sent") {
    return (
      <div className="rounded-2xl border border-forest/20 bg-secondary/60 p-6" role="status">
        <p className="font-medium">{labels.successTitle}</p>
        <p className="text-muted-foreground mt-1 text-sm">
          {labels.successBody}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      {/* Honeypot — hidden from people, filled in by bots. */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="company">Company</label>
        <input id="company" name="company" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="name">
          {labels.name} <Required>{labels.required}</Required>
        </Label>
        <Input
          id="name"
          name="name"
          required
          autoComplete="name"
          onInput={() => clearError("name")}
          {...errorProps("name")}
        />
        {errorLine("name")}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="email">
          {labels.email} <Required>{labels.required}</Required>
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          onInput={() => clearError("email")}
          {...errorProps("email")}
        />
        {errorLine("email")}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="phone">{labels.phone}</Label>
        <Input id="phone" name="phone" type="tel" autoComplete="tel" />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="message">
          {labels.message} <Required>{labels.required}</Required>
        </Label>
        <Textarea
          id="message"
          name="message"
          required
          rows={5}
          placeholder={labels.placeholder}
          onInput={() => clearError("message")}
          {...errorProps("message")}
        />
        {errorLine("message")}
      </div>

      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={status === "sending"}
        className="btn btn-canopy btn-lg mt-2 justify-center disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "sending" ? labels.sending : labels.submit}
      </button>
    </form>
  );
}

type Field = "name" | "email" | "message";
const FIELDS: Field[] = ["name", "email", "message"];

/** "(required)" after a label, quieter than the label itself. */
function Required({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-normal text-muted-foreground">({children})</span>
  );
}
