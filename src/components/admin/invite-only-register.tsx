"use client";

import { useAdminLocale } from "@/components/admin/admin-locale";
import Link from "next/link";

export function InviteOnlyRegister() {
  const { t } = useAdminLocale();

  return (
    <Link
      href="/login"
      className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#6d0808] text-sm font-medium text-[#f3ebe0] transition hover:bg-[#5a0606]"
    >
      {t.goToSignIn}
    </Link>
  );
}
