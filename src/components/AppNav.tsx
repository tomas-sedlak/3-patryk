"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const links = [
  { href: "/home", label: "Home" },
  { href: "/agenda", label: "Agenda" },
  { href: "/live/main", label: "Live" },
  { href: "/gallery", label: "Gallery" },
  { href: "/ticket", label: "Ticket" },
];

const moreLinks = [
  { href: "/map", label: "Venue map" },
  { href: "/profile", label: "Profile & connections" },
  { href: "/recap", label: "Event recap" },
];

export function AppNav() {
  const pathname = usePathname();
  const more = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dismissOutside = (event: PointerEvent) => {
      if (more.current && event.target instanceof Node && !more.current.contains(event.target)) {
        more.current.open = false;
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !more.current?.open) return;
      const hadFocus = more.current.contains(document.activeElement);
      more.current.open = false;
      if (hadFocus) more.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, []);
  if (
    pathname === "/" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/speaker") ||
    pathname.startsWith("/organizer") ||
    pathname.startsWith("/staff")
  ) {
    return null;
  }

  const isActive = (href: string) => href === "/live/main"
    ? pathname.startsWith("/live/")
    : pathname === href || pathname.startsWith(href + "/");
  const moreActive = moreLinks.some((link) => isActive(link.href));

  return (
    <nav aria-label="Participant navigation" className="nav-blur fixed bottom-0 inset-x-0 z-40 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
      <div className="mx-auto flex max-w-2xl items-center gap-1">
        {links.map((l) => {
          const active = isActive(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              onClick={() => { if (more.current) more.current.open = false; }}
              className={`flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg px-1 text-xs font-medium ${
                active ? "bg-[var(--bg-elevated)] text-[var(--accent)]" : "text-[var(--muted)]"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
        <details ref={more} className="relative min-w-0 flex-1">
          <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-center rounded-lg px-1 text-xs font-medium ${moreActive ? "bg-[var(--bg-elevated)] text-[var(--accent)]" : "text-[var(--muted)]"}`}>
            More
          </summary>
          <div className="absolute bottom-full right-0 mb-3 w-56 space-y-1 rounded-xl border border-[var(--line)] bg-[var(--bg-card)] p-2 shadow-lg">
            {moreLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(link.href) ? "page" : undefined}
                onClick={() => { if (more.current) more.current.open = false; }}
                className={`flex min-h-11 items-center rounded-lg px-3 text-sm ${isActive(link.href) ? "bg-[var(--bg-elevated)] text-[var(--accent)]" : "text-[var(--ink)]"}`}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </details>
      </div>
    </nav>
  );
}
