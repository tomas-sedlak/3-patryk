// Demo flow end-to-end check.
// MUTATES the disposable seeded TECH FORWARD demo environment only.
// Do not run against production or any real data store.

import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://localhost:3100';

function parseBase(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Invalid base URL: ${raw}`);
  }
  if (url.protocol !== 'http:') {
    throw new Error(`Unsupported protocol: ${url.protocol}`);
  }
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error(`Refusing non-local host: ${url.hostname}`);
  }
  if (url.username || url.password) {
    throw new Error('Base URL must not contain credentials');
  }
  if (url.search) throw new Error('Base URL must not contain a query string');
  if (url.hash) throw new Error('Base URL must not contain a hash');
  return url.origin;
}

const origin = parseBase(base);

function urlFor(path) {
  return origin + (path.startsWith('/') ? path : '/' + path);
}

// JSON request helper: sends cookie, JSON-encodes plain objects (skips FormData),
// asserts status, returns parsed JSON.
async function request(path, cookie, method = 'GET', body, expected = 200) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  let payload;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(urlFor(path), { method, headers, body: payload });
  const text = await res.text();
  assert.equal(res.status, expected, `${method} ${path} -> ${res.status}`);
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    throw new Error(`${method} ${path} -> non-JSON body`);
  }
  return { res, data: parsed };
}

// Raw request for malformed payload cases; never parses or prints cookies/tokens.
async function requestRaw(path, cookie, method, rawBody, expected) {
  const headers = { 'content-type': 'application/json' };
  if (cookie) headers.cookie = cookie;
  const res = await fetch(urlFor(path), { method, headers, body: rawBody });
  await res.text();
  assert.equal(res.status, expected, `RAW ${method} ${path} -> ${res.status}`);
  return res;
}

function cookieFrom(res) {
  const raw = res.headers.get('set-cookie');
  assert.ok(raw, 'expected a set-cookie header');
  const pair = raw.split(';')[0].trim();
  assert.ok(pair.includes('='), 'set-cookie missing name=value pair');
  return pair;
}

async function login(role) {
  const { res } = await request('/api/auth/magic', null, 'POST', { demoEmail: `${role}@daypath.dev` });
  return cookieFrom(res);
}

async function main() {
  const attendee = await login('attendee');
  const staff = await login('staff');
  const speaker = await login('speaker');
  const organizer = await login('organizer');

  const guestEmail = 'demo-check-guest@daypath.dev';

  // Guest registration: new guest gets an international ticket and can register
  // only for the guest role, then receives a scannable ticket.
  const guestReg = await request('/api/auth/magic', null, 'POST', {
    name: 'Demo Check Guest',
    email: guestEmail,
    isInternational: true,
    interests: ['AI'],
  });
  assert.equal(guestReg.data.user.role, 'guest');
  assert.equal(guestReg.data.user.isInternational, true);
  const guest = cookieFrom(guestReg.res);
  const guestTicket = (await request('/api/ticket', guest)).data;
  assert.equal(guestTicket.user.isInternational, true);

  // Networking: guest opens a handshake; attendee scans it and both connect.
  const guestHandshake = (await request('/api/handshake', guest)).data;
  assert.ok(
    typeof guestHandshake.token === 'string' && guestHandshake.token.length > 0,
    'handshake token missing',
  );
  const guestToken = guestHandshake.token;
  const handshakeScan = (await request('/api/scan', attendee, 'POST', { token: guestToken })).data;
  assert.equal(handshakeScan.type, 'handshake');
  assert.equal(handshakeScan.person.email, guestEmail);

  // Ticket: anonymous is rejected, authenticated user gets a scannable token.
  await request('/api/ticket', null, 'GET', undefined, 401);
  const ticket = (await request('/api/ticket', attendee)).data;
  assert.ok(ticket.ticket && typeof ticket.ticket.token === 'string' && ticket.ticket.token.length > 0);
  assert.ok(ticket.event && typeof ticket.event.name === 'string');
  assert.equal(ticket.event.name, 'TECH FORWARD');

  // Entrance scan: attendee forbidden, staff accepted, repeat flagged as already.
  await request('/api/scan', attendee, 'POST', { token: ticket.ticket.token }, 403);
  const scan1 = (await request('/api/scan', staff, 'POST', { token: ticket.ticket.token })).data;
  assert.equal(scan1.ok, true);
  assert.equal(scan1.type, 'entrance');
  assert.ok('already' in scan1);
  const scan2 = (await request('/api/scan', staff, 'POST', { token: ticket.ticket.token })).data;
  assert.equal(scan2.ok, true);
  assert.equal(scan2.type, 'entrance');
  assert.equal(scan2.already, true);

  // Room QR scan for attendee.
  const roomQr = (await request('/api/room-qr/main', null)).data;
  assert.ok(typeof roomQr.token === 'string' && roomQr.token.length > 0);
  const roomScan = (await request('/api/scan', attendee, 'POST', { token: roomQr.token })).data;
  assert.equal(roomScan.ok, true);
  assert.equal(roomScan.type, 'room');

  // Agenda pick.
  const pick = (await request('/api/agenda/picks', attendee, 'POST', { sessionId: 'b1' })).data;
  assert.equal(pick.ok, true);
  assert.ok(pick.pick);

  // Deck control permissions.
  await request('/api/decks/main/control', null, 'POST', { action: 'live' }, 403);
  await request('/api/decks/main/control', attendee, 'POST', { action: 'live' }, 403);
  await requestRaw('/api/decks/main/control', speaker, 'POST', '{not-json', 400);
  await request('/api/decks/main/control', speaker, 'POST', { action: 'bogus' }, 400);
  await request('/api/decks/main/control', speaker, 'POST', { action: 'goto', index: 1.5 }, 400);
  await request('/api/decks/main/control', speaker, 'POST', { action: 'goto', index: '1' }, 400);
  await request('/api/decks/unknownsession/control', speaker, 'POST', { action: 'live' }, 404);

  const live = (await request('/api/decks/main/control', speaker, 'POST', { action: 'live' })).data;
  assert.equal(live.ok, true);
  assert.equal(live.state.currentIndex, 0);
  assert.equal(live.state.isLive, true);
  assert.ok(Number.isInteger(live.slideCount) && live.slideCount > 0);

  const deckState = (await request('/api/decks/main', attendee)).data;
  assert.ok(deckState.deck && Array.isArray(deckState.deck.slides));
  assert.ok(deckState.state);

  const clampHigh = (await request('/api/decks/main/control', speaker, 'POST', { action: 'goto', index: 999 })).data;
  assert.equal(clampHigh.state.currentIndex, live.slideCount - 1);

  const afterPrev = (await request('/api/decks/main/control', speaker, 'POST', { action: 'prev' })).data;
  assert.equal(afterPrev.state.currentIndex, live.slideCount - 2);
  const afterNext = (await request('/api/decks/main/control', speaker, 'POST', { action: 'next' })).data;
  assert.equal(afterNext.state.currentIndex, live.slideCount - 1);

  const clampLow = (await request('/api/decks/main/control', speaker, 'POST', { action: 'goto', index: -1 })).data;
  assert.equal(clampLow.state.currentIndex, 0);

  // Feedback.
  const feedback = (await request('/api/feedback', attendee, 'POST', {
    sessionId: 'main',
    rating: 3,
    comment: 'Demo flow check',
  })).data;
  assert.equal(feedback.ok, true);
  assert.ok(feedback.feedback);

  // Recap reflects ticket/check-ins/picks/feedback and networking connections.
  const recap = (await request('/api/recap', attendee)).data;
  assert.ok(recap.ticket && recap.ticket.checkedInAt, 'recap ticket missing checkedInAt');
  assert.ok(Array.isArray(recap.checkIns) && recap.checkIns.some((c) => c.sessionId === 'main'));
  assert.ok(Array.isArray(recap.picks) && recap.picks.some((p) => p.sessionId === 'b1'));
  assert.ok(
    Array.isArray(recap.feedback) && recap.feedback.some((f) => f.sessionId === 'main' && f.rating === 3),
  );
  assert.ok(
    Array.isArray(recap.connections) && recap.connections.some((c) => c.email === guestEmail),
    'recap connections missing guest handshake',
  );

  // Gallery upload from served PNG bytes.
  const iconRes = await fetch(urlFor('/icons/icon-192.png'));
  assert.equal(iconRes.status, 200, `GET /icons/icon-192.png -> ${iconRes.status}`);
  const iconBytes = await iconRes.arrayBuffer();
  assert.ok(iconBytes.byteLength > 0, 'icon PNG was empty');

  const form = new FormData();
  form.set('photo', new Blob([iconBytes], { type: 'image/png' }), 'demo-smoke.png');
  form.set('caption', 'Demo flow check');
  form.set('sessionId', 'main');
  const uploaded = (await request('/api/photos', attendee, 'POST', form)).data;
  assert.equal(uploaded.ok, true);
  assert.ok(uploaded.photo && uploaded.photo.id);

  const gallery = (await request('/api/photos', attendee)).data;
  assert.ok(Array.isArray(gallery.photos));
  assert.ok(gallery.photos.some((p) => p.id === uploaded.photo.id), 'uploaded photo missing from gallery');

  // End control.
  const ended = (await request('/api/decks/main/control', organizer, 'POST', { action: 'end' })).data;
  assert.equal(ended.ok, true);
  assert.equal(ended.state.isLive, false);

  // Export requires organizer and returns CSV.
  const exportRes = await fetch(urlFor('/api/export'), { headers: { cookie: organizer } });
  assert.equal(exportRes.status, 200, `GET /api/export -> ${exportRes.status}`);
  const contentType = exportRes.headers.get('content-type') ?? '';
  assert.ok(contentType.startsWith('text/csv'), `unexpected export content-type: ${contentType}`);
  await exportRes.arrayBuffer();

  console.log(
    'PASS demo-flow: guest registration, tickets, scans, networking handshake, agenda, deck control, feedback, recap, gallery, export',
  );
}

main().catch((error) => {
  console.error('FAIL demo-flow:', error && error.message ? error.message : error);
  process.exitCode = 1;
});
