import test from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import * as webpush from "web-push";
import { sendPushRequest } from "../src/lib/push-transport.ts";

test("fetch transport sends the encrypted binary Web Push request without Node HTTPS", async () => {
  const receiver = createECDH("prime256v1");
  receiver.generateKeys();
  const vapid = webpush.generateVAPIDKeys();
  const details = webpush.generateRequestDetails({
    endpoint: "https://push.example.com/subscription",
    keys: { p256dh: receiver.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") },
  }, JSON.stringify({ title: "Programme update", body: "The room is ready" }), {
    vapidDetails: { subject: "mailto:team@example.com", publicKey: vapid.publicKey, privateKey: vapid.privateKey },
  });
  let requests = 0;
  const result = await sendPushRequest(details, async (url, init) => {
    requests++;
    assert.equal(url, details.endpoint);
    assert.equal(init.method, "POST");
    assert.equal(init.headers, details.headers);
    assert.ok(init.body instanceof Uint8Array);
    assert.deepEqual(init.body, new Uint8Array(details.body));
    assert.ok(init.body.byteLength > 0);
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(details.headers["Content-Encoding"], "aes128gcm");
    assert.ok(details.headers.Authorization);
    return new Response(null, { status: 201 });
  });
  assert.equal(requests, 1);
  assert.deepEqual(result, { sent: true, expired: false });
});

const details = { endpoint: "https://push.example.com/subscription", method: "POST", headers: {}, body: null };

test("only 404 and 410 responses mark subscriptions expired", async () => {
  for (const status of [200, 201, 202, 204, 400, 401, 403, 404, 410, 429, 500, 503]) {
    const result = await sendPushRequest(details, async () => new Response(null, { status }));
    assert.deepEqual(result, { sent: status >= 200 && status < 300, expired: status === 404 || status === 410 }, `status ${status}`);
  }
});

test("network failures do not report delivery or expire the subscription", async () => {
  const result = await sendPushRequest(details, async () => { throw new Error("Network unavailable"); });
  assert.deepEqual(result, { sent: false, expired: false });
});

test("push response bodies are cancelled after their status is read", async () => {
  let cancelled = false;
  const response = new Response(new ReadableStream({ cancel() { cancelled = true; } }), { status: 201 });
  assert.deepEqual(await sendPushRequest(details, async () => response), { sent: true, expired: false });
  assert.equal(cancelled, true);
});
