"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";

export function ProfileClient() {
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <Link href="/recap" className="btn btn-teal">
        Open my recap
      </Link>
      <Link href="/staff/scan" className="btn btn-ghost">
        Open scanner (handshake / room)
      </Link>
      <button className="btn btn-ghost" onClick={logout}>
        Sign out
      </button>
    </div>
  );
}
