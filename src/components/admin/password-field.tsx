"use client";

import { useAdminLocale } from "@/components/admin/admin-locale";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "cn";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export function PasswordField({
  id,
  label,
  placeholder,
  autoComplete,
  value,
  onChange,
  invalid = false,
  inputClassName,
}: {
  id: string;
  label: string;
  placeholder: string;
  autoComplete: string;
  value: string;
  onChange: (next: string) => void;
  invalid?: boolean;
  inputClassName?: string;
}) {
  const { t } = useAdminLocale();
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-[#2d0000]">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={6}
          placeholder={placeholder}
          value={value}
          aria-invalid={invalid || undefined}
          className={cn("pr-10", inputClassName)}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6a4f45] transition hover:bg-[#2d0000]/5 hover:text-[#2d0000]"
          aria-label={visible ? t.hidePassword : t.showPassword}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden strokeWidth={1.75} />
          ) : (
            <Eye className="size-4" aria-hidden strokeWidth={1.75} />
          )}
        </button>
      </div>
    </div>
  );
}
