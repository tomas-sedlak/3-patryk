import assert from "node:assert/strict";

const BASE = "http://localhost:3100";

async function login(role) {
  const res = await fetch(`${BASE}/api/auth/magic`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ demoEmail: `${role}@daypath.dev` }),
  });
  assert.equal(res.status, 200, `${role} login should return 200, got ${res.status}`);
  const raw = res.headers.get("set-cookie");
  assert.ok(raw, `${role} login should set a cookie`);
  const cookie = raw.split(";")[0];
  assert.match(cookie, /=.+/, `${role} cookie should have a value`);
  return cookie;
}

async function check() {
  // Anonymous access is rejected and redirected to the / root page.
  const anon = await fetch(`${BASE}/organizer/run-sheet`, { redirect: "manual" });
  assert.ok([307, 308].includes(anon.status), `anonymous should get 307/308, got ${anon.status}`);
  assert.equal(new URL(anon.headers.get("location") ?? "", BASE).pathname, "/");

  // Non-organizer roles are sent to /home.
  for (const role of ["attendee", "staff", "speaker"]) {
    const cookie = await login(role);
    const res = await fetch(`${BASE}/organizer/run-sheet`, { redirect: "manual", headers: { cookie } });
    assert.ok([307, 308].includes(res.status), `${role} should get 307/308, got ${res.status}`);
    assert.equal(new URL(res.headers.get("location") ?? "", BASE).pathname, "/home", `${role} should redirect to /home`);
  }

  // Organizer gets the rendered run sheet page.
  const organizer = await login("organizer");
  const res = await fetch(`${BASE}/organizer/run-sheet`, { headers: { cookie: organizer } });
  assert.equal(res.status, 200, `organizer should get 200, got ${res.status}`);
  assert.ok((res.headers.get("content-type") ?? "").includes("text/html"), "run sheet should be served as text/html");
  const html = await res.text();
  for (const text of [
    "Run sheet",
    "Run sheet room",
    "Find sessions",
    "Print run sheet",
    "Export run sheet CSV",
    "Programme",
    "Main program",
  ]) {
    assert.ok(html.includes(text), `run sheet HTML should contain "${text}"`);
  }
  for (const secret of ["attendee@daypath.dev", "guest@daypath.dev", "tokenHash"]) {
    assert.ok(!html.includes(secret), `run sheet HTML should not leak "${secret}"`);
  }

  // Control room links to the run sheet.
  const room = await fetch(`${BASE}/organizer`, { headers: { cookie: organizer } });
  assert.equal(room.status, 200, `organizer control room should get 200, got ${room.status}`);
  const roomHtml = await room.text();
  assert.ok(roomHtml.includes('href="/organizer/run-sheet"'), "control room should link to /organizer/run-sheet");
}

try {
  await check();
  console.log("PASS run-sheet check");
} catch (error) {
  console.log("FAIL run-sheet check:", error?.message ?? error);
  process.exitCode = 1;
}
