"use client";

import { useAdminLocale } from "@/components/admin/admin-locale";
import type { StaffRole } from "@/lib/staff-role-shared";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";

function linkIsCurrent(pathname: string, href: string) {
  if (href === "/admin") {
    return pathname === "/admin" || pathname === "/admin/overview";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

const links = [
  {
    href: "/admin",
    key: "overview" as const,
    superOnly: false,
    roles: ["owner", "manager"] as StaffRole[],
  },
  {
    href: "/admin/menu",
    key: "menuNav" as const,
    superOnly: false,
    roles: ["owner", "manager"] as StaffRole[],
  },
  {
    href: "/admin/tables",
    key: "tablesQr" as const,
    superOnly: false,
    roles: ["owner", "manager", "waiter"] as StaffRole[],
  },
  {
    href: "/admin/kitchen",
    key: "kitchen" as const,
    superOnly: false,
    roles: ["owner", "manager", "waiter"] as StaffRole[],
  },
  {
    href: "/admin/analytics",
    key: "analytics" as const,
    superOnly: false,
    roles: ["owner"] as StaffRole[],
  },
  {
    href: "/admin/settings",
    key: "settings" as const,
    superOnly: false,
    roles: ["owner", "manager"] as StaffRole[],
  },
  {
    href: "/admin/staff",
    key: "staffNav" as const,
    superOnly: false,
    roles: ["owner"] as StaffRole[],
  },
  {
    href: "/admin/super-admin",
    key: "superAdmin" as const,
    superOnly: true,
    roles: [] as StaffRole[],
  },
];

export function AdminNav({
  showSuperAdmin = false,
  showRestaurantTabs = true,
  staffRole = null,
}: {
  showSuperAdmin?: boolean;
  showRestaurantTabs?: boolean;
  staffRole?: StaffRole | null;
}) {
  const pathname = usePathname();
  const { t } = useAdminLocale();
  const [clickedHref, setClickedHref] = useState<string | null>(null);
  const pendingHref =
    clickedHref && !linkIsCurrent(pathname, clickedHref) ? clickedHref : null;
  const isSuperAdminPage =
    pathname === "/admin/super-admin" || pathname.startsWith("/admin/super-admin/");

  const items = useMemo(
    () =>
      links.filter((link) => {
        if (link.superOnly) return showSuperAdmin;
        if (!showRestaurantTabs) return false;
        if (!staffRole) return false;
        return link.roles.includes(staffRole);
      }),
    [showRestaurantTabs, showSuperAdmin, staffRole],
  );

  // Super-admin dashboard has its own chrome; hide the single redundant tab.
  if (isSuperAdminPage && !showRestaurantTabs) {
    return null;
  }

  return (
    <nav
      className={cn(
        "flex flex-wrap gap-2 print:hidden",
        isSuperAdminPage
          ? "rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm"
          : "border-b border-secondary/30 pb-4",
      )}
    >
      {items.map((link) => {
        const active = pendingHref
          ? pendingHref === link.href
          : linkIsCurrent(pathname, link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            prefetch
            onClick={() => setClickedHref(link.href)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              isSuperAdminPage
                ? active
                  ? "bg-[#2563eb] text-white shadow-sm"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                : active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t[link.key]}
          </Link>
        );
      })}
    </nav>
  );
}
