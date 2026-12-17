"use client";

import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingContactT } from "@/lib/landing-contact-i18n";

type FormStatus = "idle" | "submitting" | "sent" | "error";

export function ContactContent() {
  const { locale } = useLandingLocale();
  const copy = landingContactT(locale);
  const [status, setStatus] = useState<FormStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    setStatus("submitting");
    setError(null);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? ""),
          venue: String(data.get("venue") ?? ""),
          contact: String(data.get("contact") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.error || copy.errorGeneric);
      }
      setStatus("sent");
      form.reset();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : copy.errorGeneric);
    }
  }

  return (
    <div className="bg-[#f3ebe0]">
      <section className="relative overflow-x-clip border-b border-[#2d0000]/8 bg-[#120e0d] px-4 py-16 sm:px-8 sm:py-28">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(109,8,8,0.45),transparent_55%),radial-gradient(ellipse_at_90%_80%,rgba(246,231,193,0.08),transparent_45%)]"
        />
        <div className="relative mx-auto max-w-3xl text-center">
          <h1 className="text-balance text-[1.65rem] font-semibold tracking-[-0.03em] text-[#f6e7c1] sm:text-5xl sm:leading-[1.18]">
            {copy.title}
          </h1>
          <p className="mt-6 text-pretty text-base leading-[1.75] text-[#f3ebe0]/72 sm:mt-10 sm:text-lg sm:leading-[1.8]">
            {copy.body}
          </p>
          <a
            href={`mailto:${copy.email}`}
            className="mt-8 inline-flex max-w-full items-center justify-center gap-2 break-all text-base font-medium text-[#f6e7c1] transition hover:text-[#ebe3d4] sm:mt-10 sm:text-lg"
          >
            <Mail className="size-4 shrink-0 opacity-80" aria-hidden strokeWidth={1.75} />
            <span className="min-w-0 text-left">
              <span className="text-[#f3ebe0]/55">{copy.emailLabel}: </span>
              {copy.email}
            </span>
          </a>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto w-full min-w-0 max-w-xl">
          <h2 className="text-xl font-semibold tracking-[-0.03em] text-[#2d0000] sm:text-3xl">
            {copy.formTitle}
          </h2>

          {status === "sent" ? (
            <div className="mt-8 rounded-2xl border border-[#6d0808]/15 bg-[#faf6ef] px-5 py-6 text-sm leading-relaxed text-[#5c4038] sm:text-base">
              {copy.success}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 grid gap-5">
              <div className="grid gap-2">
                <Label htmlFor="contact-name" className="text-[#2d0000]">
                  {copy.nameLabel}
                </Label>
                <Input
                  id="contact-name"
                  name="name"
                  required
                  autoComplete="name"
                  disabled={status === "submitting"}
                  placeholder={copy.namePlaceholder}
                  className="h-11 border-[#2d0000]/15 bg-[#faf6ef] text-[#2d0000] placeholder:text-[#6a4f45]/55 focus-visible:border-[#6d0808]/40 focus-visible:ring-[#6d0808]/20"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="contact-venue" className="text-[#2d0000]">
                  {copy.venueLabel}
                </Label>
                <Input
                  id="contact-venue"
                  name="venue"
                  required
                  disabled={status === "submitting"}
                  placeholder={copy.venuePlaceholder}
                  className="h-11 border-[#2d0000]/15 bg-[#faf6ef] text-[#2d0000] placeholder:text-[#6a4f45]/55 focus-visible:border-[#6d0808]/40 focus-visible:ring-[#6d0808]/20"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="contact-reach" className="text-[#2d0000]">
                  {copy.contactLabel}
                </Label>
                <Input
                  id="contact-reach"
                  name="contact"
                  required
                  autoComplete="email"
                  disabled={status === "submitting"}
                  placeholder={copy.contactPlaceholder}
                  className="h-11 border-[#2d0000]/15 bg-[#faf6ef] text-[#2d0000] placeholder:text-[#6a4f45]/55 focus-visible:border-[#6d0808]/40 focus-visible:ring-[#6d0808]/20"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="contact-message" className="text-[#2d0000]">
                  {copy.messageLabel}
                </Label>
                <Textarea
                  id="contact-message"
                  name="message"
                  required
                  rows={5}
                  disabled={status === "submitting"}
                  placeholder={copy.messagePlaceholder}
                  className="min-h-28 border-[#2d0000]/15 bg-[#faf6ef] text-[#2d0000] placeholder:text-[#6a4f45]/55 focus-visible:border-[#6d0808]/40 focus-visible:ring-[#6d0808]/20"
                />
              </div>

              {error ? (
                <p className="text-sm text-[#6d0808]" role="alert">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={status === "submitting"}
                className="mt-1 inline-flex h-11 items-center justify-center rounded-xl bg-[#6d0808] px-5 text-sm font-semibold text-[#f3ebe0] transition hover:bg-[#5a0606] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d0808]/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {status === "submitting" ? copy.submitting : copy.submit}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
