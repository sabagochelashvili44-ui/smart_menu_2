"use client";

import { useState, type FormEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLandingLocale } from "@/components/landing/landing-locale";
import { landingAccessT } from "@/lib/landing-access-i18n";
import { cn } from "@/lib/utils";

type RequestAccessModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type FormStatus = "idle" | "submitting" | "sent" | "error";

const fieldClass =
  "h-10 border-[#f3ebe0]/18 bg-[#f3ebe0]/06 text-[#f6e7c1] placeholder:text-[#f3ebe0]/35 focus-visible:border-[#f6e7c1]/50 focus-visible:ring-[#f6e7c1]/20";

export function RequestAccessModal({
  open,
  onOpenChange,
}: RequestAccessModalProps) {
  const { locale } = useLandingLocale();
  const copy = landingAccessT(locale);
  const [status, setStatus] = useState<FormStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    setStatus("submitting");
    setError(null);

    try {
      const response = await fetch("/api/access-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          restaurant: String(data.get("restaurant") ?? ""),
          note: String(data.get("note") ?? ""),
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

  function handleOpenChange(next: boolean) {
    if (!next) {
      setStatus("idle");
      setError(null);
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[min(90dvh,40rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto border border-[#f3ebe0]/12 bg-[#120e0d]/96 p-4 text-[#f6e7c1] shadow-[0_24px_80px_rgba(0,0,0,0.55)] ring-0 backdrop-blur-xl sm:w-full sm:p-6",
        )}
        overlayClassName="bg-black/60 supports-backdrop-filter:backdrop-blur-md"
      >
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-[-0.02em] text-[#f6e7c1]">
            {copy.title}
          </DialogTitle>
          <DialogDescription className="text-sm text-[#f3ebe0]/62">
            {copy.body}
          </DialogDescription>
        </DialogHeader>

        {status === "sent" ? (
          <div className="rounded-xl border border-[#f6e7c1]/20 bg-[#f6e7c1]/10 px-4 py-5 text-sm leading-relaxed text-[#f3ebe0]/90">
            {copy.success}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="access-name" className="text-[#f3ebe0]/80">
                {copy.nameLabel}
              </Label>
              <Input
                id="access-name"
                name="name"
                required
                autoComplete="name"
                disabled={status === "submitting"}
                className={fieldClass}
                placeholder={copy.namePlaceholder}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="access-email" className="text-[#f3ebe0]/80">
                {copy.emailLabel}
              </Label>
              <Input
                id="access-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                disabled={status === "submitting"}
                className={fieldClass}
                placeholder={copy.emailPlaceholder}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="access-restaurant" className="text-[#f3ebe0]/80">
                {copy.restaurantLabel}
              </Label>
              <Input
                id="access-restaurant"
                name="restaurant"
                required
                disabled={status === "submitting"}
                className={fieldClass}
                placeholder={copy.restaurantPlaceholder}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="access-note" className="text-[#f3ebe0]/80">
                {copy.noteLabel}{" "}
                <span className="font-normal text-[#f3ebe0]/40">
                  {copy.noteOptional}
                </span>
              </Label>
              <Textarea
                id="access-note"
                name="note"
                rows={3}
                disabled={status === "submitting"}
                className={cn(
                  "min-h-20",
                  fieldClass.replace("h-10 ", ""),
                )}
                placeholder={copy.notePlaceholder}
              />
            </div>
            {error ? (
              <p className="text-sm text-[#f0b4a8]" role="alert">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={status === "submitting"}
              className="mt-1 inline-flex h-11 items-center justify-center rounded-xl bg-[#f6e7c1] px-4 text-sm font-semibold text-[#3a0a0a] transition hover:bg-[#ebe3d4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6e7c1]/50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {status === "submitting" ? copy.submitting : copy.submit}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
