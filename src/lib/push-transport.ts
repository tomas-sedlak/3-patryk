import type { RequestDetails } from "web-push";

/** Send the encrypted Web Push request using the fetch API available in Workers and Node. */
export async function sendPushRequest(details: RequestDetails, fetchImpl: typeof fetch = fetch) {
  try {
    const response = await fetchImpl(details.endpoint, {
      method: details.method,
      headers: details.headers,
      body: details.body ? new Uint8Array(details.body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    // Push services have no useful response body; release it before the next recipient.
    await response.body?.cancel().catch(() => {});
    return { sent: response.ok, expired: response.status === 404 || response.status === 410 };
  } catch {
    return { sent: false, expired: false };
  }
}
