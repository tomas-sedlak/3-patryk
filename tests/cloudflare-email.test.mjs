import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// The source uses Next's extensionless TS imports; a data module keeps these pure
// mocked-provider tests runnable with Node's built-in TypeScript support.
const source = (await readFile(new URL("../src/lib/cloudflare-email.ts", import.meta.url), "utf8"))
  .replace('"./email-signin"', JSON.stringify(new URL("../src/lib/email-signin.ts", import.meta.url).href));
const { stripTypeScriptTypes } = await import("node:module");
const { cloudflareEmailConfig, sendSignInEmail } = await import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source)).toString("base64")}`);

const env = { CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_EMAIL_API_TOKEN: "test-token", CLOUDFLARE_EMAIL_FROM: "login@example.com", APP_URL: "https://events.example.com" };
const config = cloudflareEmailConfig(env);
const link = "https://events.example.com/auth/verify#token=" + "b".repeat(64);
test("email configuration requires canonical origin and server credentials", () => {
  assert.equal(config.from, "login@example.com");
  for (const key of Object.keys(env)) assert.equal(cloudflareEmailConfig({ ...env, [key]: "" }), null);
  assert.equal(cloudflareEmailConfig({ ...env, APP_URL: "http://attacker.example" }), null);
  assert.equal(cloudflareEmailConfig({ ...env, CLOUDFLARE_EMAIL_API_TOKEN: "", CLOUDFLARE_API_TOKEN: "fallback-token" }).token, "fallback-token");
});

test("Cloudflare REST request sends the expected email and accepts queued or delivered status", async () => {
  for (const status of ["queued", "delivered"]) {
    let request;
    await sendSignInEmail(config, " USER@example.com ", link, async (url, init) => {
      request = { url, init };
      return Response.json({ success: true, errors: [], result: { message_id: "message", [status]: ["user@example.com"] } });
    });
    assert.equal(request.url, `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/email/sending/send`);
    assert.equal(request.init.headers.Authorization, "Bearer test-token");
    const body = JSON.parse(request.init.body);
    assert.equal(body.to, "user@example.com");
    assert.equal(body.from, "login@example.com");
    assert.ok(body.text.includes(link));
    assert.ok(body.html.includes("Continue"));
  }
});

test("provider rejection, suppressed recipients and malformed responses fail without leaking details", async () => {
  const responses = [
    Response.json({ success: false, errors: [{ message: "provider-secret" }] }, { status: 403 }),
    Response.json({ success: true, result: { message_id: "message", queued: [], suppressed_recipients: ["user@example.com"] } }),
    Response.json({ success: true, result: { message_id: "message", queued: ["someone@example.com"] } }),
    Response.json({ success: true, result: { message_id: "message", queued: ["user@example.com"], permanent_bounces: ["user@example.com"] } }),
    Response.json({ success: true }), new Response("not-json"),
  ];
  for (const response of responses) await assert.rejects(sendSignInEmail(config, "user@example.com", link, async () => response), (error) => {
    assert.ok(!error.message.includes("provider-secret"));
    assert.ok(!error.message.includes("test-token"));
    assert.ok(!error.message.includes(link));
    return true;
  });
  await assert.rejects(sendSignInEmail(config, "user@example.com", link, async () => { throw new Error(link); }), /Unable to send/);
});

test("email sender refuses an off-origin sign-in URL before making a request", async () => {
  let called = false;
  await assert.rejects(sendSignInEmail(config, "user@example.com", "https://attacker.example/auth/verify#token=x", async () => { called = true; return Response.json({}); }));
  assert.equal(called, false);
});

test("native Worker email binding needs no API token and is preferred over REST", async () => {
  let sent;
  const binding = { async send(message) { sent = message; return { messageId: "worker-message" }; } };
  const workerConfig = cloudflareEmailConfig({ APP_URL: env.APP_URL, CLOUDFLARE_EMAIL_FROM: env.CLOUDFLARE_EMAIL_FROM }, binding);
  assert.equal(workerConfig.binding, binding);
  assert.equal(workerConfig.token, undefined);
  assert.equal(cloudflareEmailConfig({ CLOUDFLARE_EMAIL_FROM: env.CLOUDFLARE_EMAIL_FROM }, binding), null);
  assert.equal(cloudflareEmailConfig({ APP_URL: env.APP_URL }, binding), null);
  let fetched = false;
  await sendSignInEmail(workerConfig, "user@example.com", link, async () => { fetched = true; throw Error("REST should not be called"); });
  assert.equal(fetched, false);
  assert.equal(sent.to, "user@example.com");
  assert.equal(sent.from, env.CLOUDFLARE_EMAIL_FROM);
  assert.ok(sent.text.includes(link));
  assert.ok(sent.html.includes("Continue"));
});

test("native Worker email failures and missing message IDs are generic and never fall back to REST", async () => {
  for (const send of [async () => ({}), async () => ({ messageId: "" }), async () => { throw new Error(`provider-secret ${link}`); }]) {
    const workerConfig = cloudflareEmailConfig(env, { send });
    let fetched = false;
    await assert.rejects(sendSignInEmail(workerConfig, "user@example.com", link, async () => { fetched = true; return Response.json({}); }), (error) => {
      assert.equal(error.message, "Unable to send the sign-in email. Please try again later.");
      return true;
    });
    assert.equal(fetched, false);
  }
});
