import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GalleryClient } from "./GalleryClient";

export default async function GalleryPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");

  const photos = await prisma.photo.findMany({
    where: { approved: true },
    orderBy: { createdAt: "desc" },
    take: 60,
    include: { user: { select: { name: true } } },
  });

  return (
    <main className="fade-up space-y-5">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-[var(--accent-2)]">Crowd</p>
        <h1 className="display text-4xl font-bold">Event gallery</h1>
        <p className="mt-2 text-[var(--muted)]">
          Snap a moment — it appears on everyone’s wall in realtime.
        </p>
      </header>
      <GalleryClient
        initial={photos.map((p) => ({
          id: p.id,
          url: p.url,
          caption: p.caption,
          name: p.user.name,
          createdAt: p.createdAt.toISOString(),
        }))}
      />
    </main>
  );
}
