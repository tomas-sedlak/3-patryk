import * as webpush from "web-push";
import { prisma } from "./db";
import { sendPushRequest } from "./push-transport";

let configured = false;

function configure() {
  if (configured) return;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:team@daypath.dev";
  if (publicKey && privateKey && !publicKey.includes("EXAMPLE")) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  }
}

export function getVapidPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || "";
}

export async function sendPushToUser(
  userId: string,
  payload: { title: string; body: string; url?: string },
) {
  configure();
  if (!configured) {
    console.warn("VAPID not configured; skip push");
    return { sent: 0, skipped: true };
  }

  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  let sent = 0;
  for (const sub of subs) {
    try {
      const details = webpush.generateRequestDetails(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(payload),
      );
      const result = await sendPushRequest(details);
      if (result.sent) sent++;
      if (result.expired) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
      }
    } catch {
      // Invalid subscription/encryption data affects this recipient only.
    }
  }
  return { sent, skipped: false };
}

export async function sendPushToRoles(
  roles: string[],
  payload: { title: string; body: string; url?: string },
) {
  const users = await prisma.user.findMany({
    where: { role: { in: roles } },
    select: { id: true },
  });
  let total = 0;
  for (const u of users) {
    const r = await sendPushToUser(u.id, payload);
    total += r.sent;
  }
  return total;
}

export async function broadcastPush(payload: { title: string; body: string; url?: string }) {
  const users = await prisma.user.findMany({ select: { id: true } });
  let total = 0;
  for (const u of users) {
    const r = await sendPushToUser(u.id, payload);
    total += r.sent;
  }
  return total;
}
