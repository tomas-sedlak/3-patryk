import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "daypath-events",
    domains: ["events.sobek.sk"],
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-29",
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ name: "daypath-events-db" }),
      UPLOADS: bindings.r2({ name: "daypath-events-uploads" }),
      EMAIL: bindings.sendEmail({ allowedSenderAddresses: ["login@sobek.sk"] }),
      APP_URL: bindings.text("https://events.sobek.sk"),
      CLOUDFLARE_EMAIL_FROM: bindings.text("login@sobek.sk"),
      SESSION_SECRET: bindings.secret(),
      TICKET_JWT_SECRET: bindings.secret(),
      ORGANIZER_EMAILS: bindings.secret(),
      VAPID_PUBLIC_KEY: bindings.secret(),
      VAPID_PRIVATE_KEY: bindings.secret(),
      VAPID_SUBJECT: bindings.secret(),
    },
  }),
});
