"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/home", label: "Home" },
  { href: "/agenda", label: "Agenda" },
  { href: "/live/main", label: "Live" },
  { href: "/gallery", label: "Gallery" },
  { href: "/ticket", label: "Ticket" },
];

export function AppNav() {
  const pathname = usePathname();
  if (
    pathname === "/" ||
    pathname.startsWith("/speaker") ||
    pathname.startsWith("/organizer") ||
    pathname.startsWith("/staff")
  ) {
    return null;
  }

  return (
    <nav className="nav-blur fixed bottom-0 inset-x-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-1 rounded-full border border-[var(--line)] bg-[rgba(13,31,24,0.9)] p-1.5">
        {links.map((l) => {
          const active = pathname === l.href || pathname.startsWith(l.href + "/");
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`flex-1 rounded-full px-2 py-2.5 text-center text-xs font-semibold transition ${
                active ? "bg-[var(--accent)] text-[#0a160f]" : "text-[var(--muted)]"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
