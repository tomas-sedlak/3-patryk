import assert from 'assert/strict';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';

const API = 'http://localhost:3100';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'file:../.perun/demo-ready.db',
    },
  },
});

/** Helper to perform magic login and return cookie and user id */
async function login(role) {
  const res = await fetch(`${API}/api/auth/magic`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ demoEmail: `${role}@daypath.dev` }),
  });
  assert.equal(res.status, 200, `Login ${role} should succeed`);
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'set-cookie header missing');
  const cookie = setCookie.split(';')[0];
  const json = await res.json();
  const userId = json?.user?.id;
  assert.ok(userId, 'login response missing user id');
  return { cookie, userId };
}

/** Helper to POST check-in. Accepts a whole body object or a raw string body. */
async function postCheckIn(body, cookie) {
  const res = await fetch(`${API}/api/organizer/check-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, raw: text };
}

(async () => {
  const createdIds = [];
  try {
    // ----- create synthetic guests (role guest) -----
    const u1 = await prisma.user.create({
      data: {
        id: randomUUID(),
        email: `guest1-${randomUUID()}@example.invalid`,
        name: 'Manual checkin fixture 1',
        role: 'guest',
      },
    });
    createdIds.push(u1.id);

    const u2 = await prisma.user.create({
      data: {
        id: randomUUID(),
        email: `guest2-${randomUUID()}@example.invalid`,
        name: 'Manual checkin fixture 2',
        role: 'guest',
      },
    });
    createdIds.push(u2.id);

    // Only guest1 gets a ticket; guest2 stays ticketless for the 409 case
    await prisma.ticket.create({
      data: {
        userId: u1.id,
        tokenHash: 'synthetic-test-only',
      },
    });

    // ----- logins -----
    const { cookie: organizerCookie } = await login('organizer');
    const { cookie: staffCookie, userId: staffUserId } = await login('staff');
    const { cookie: attendeeCookie } = await login('attendee');

    // ----- anonymous (no cookie) -----
    let resp = await postCheckIn({ userId: u1.id }, '');
    assert.equal(resp.status, 401, 'anonymous should get 401');

    // ----- logged in attendee -----
    resp = await postCheckIn({ userId: u1.id }, attendeeCookie);
    assert.equal(resp.status, 403, 'attendee should get 403');

    // ----- logged in staff -----
    resp = await postCheckIn({ userId: u1.id }, staffCookie);
    assert.equal(resp.status, 403, 'staff should get 403');

    // ----- malformed JSON with organizer cookie -----
    resp = await postCheckIn('{', organizerCookie);
    assert.equal(resp.status, 400, 'malformed JSON should be 400');

    // ----- raw invalid bodies -----
    const badCases = [
      null,
      [],
      {},
      { userId: 5 },
      { userId: '' },
      { userId: ' ' },
      { userId: 'a'.repeat(201) },
    ];
    for (const bad of badCases) {
      resp = await postCheckIn(bad, organizerCookie);
      assert.equal(resp.status, 400, `payload ${JSON.stringify(bad)} should be 400`);
    }

    // ----- unknown target (organizer cookie, random userId) -----
    const unknownId = randomUUID();
    resp = await postCheckIn({ userId: unknownId }, organizerCookie);
    assert.equal(resp.status, 404, 'unknown target should be 404');

    // ----- staff as TARGET (organizer cookie, staff userId) -----
    resp = await postCheckIn({ userId: staffUserId }, organizerCookie);
    assert.equal(resp.status, 400, 'staff target should be 400');

    // ----- ticketless user (guest2) should be 409 -----
    resp = await postCheckIn({ userId: u2.id }, organizerCookie);
    assert.equal(resp.status, 409, 'user without ticket should be 409');
    const ticketlessCount = await prisma.ticket.count({ where: { userId: u2.id } });
    assert.equal(ticketlessCount, 0, 'ticketless fixture must have zero tickets');

    // ----- first valid check-in -----
    resp = await postCheckIn({ userId: u1.id }, organizerCookie);
    assert.equal(resp.status, 200, 'first valid check-in should be 200');
    assert.deepEqual(Object.keys(resp.json).sort(), ['already', 'attendee'],
      'response must have exactly keys already and attendee');
    assert.deepEqual(Object.keys(resp.json.attendee).sort(), ['checkedInAt', 'id'],
      'attendee must have exactly keys checkedInAt and id');
    assert.equal(resp.json.attendee.id, u1.id, 'attendee.id mismatch');
    assert.equal(resp.json.already, false, 'already should be false first time');
    const firstTs = resp.json.attendee.checkedInAt;
    assert.equal(typeof firstTs, "string", 'checkedInAt should be a string');
    assert.ok(Number.isFinite(Date.parse(firstTs)), 'checkedInAt should be a valid timestamp');
    let dbTicket = await prisma.ticket.findUnique({ where: { userId: u1.id } });
    assert.ok(dbTicket?.checkedInAt, 'DB ticket should have checkedInAt');
    assert.equal(dbTicket.checkedInAt.toISOString(), firstTs,
      'DB timestamp should match response');

    // ----- repeat check-in -----
    resp = await postCheckIn({ userId: u1.id }, organizerCookie);
    assert.equal(resp.status, 200, 'repeat check-in should be 200');
    assert.equal(resp.json.already, true, 'already should be true on repeat');
    assert.equal(resp.json.attendee.checkedInAt, firstTs,
      'repeat check-in should return the same timestamp');
    dbTicket = await prisma.ticket.findUnique({ where: { userId: u1.id } });
    assert.equal(dbTicket.checkedInAt.toISOString(), firstTs,
      'DB timestamp should still match after repeat');

    // ----- concurrency: reset only this user's ticket, then 3 parallel calls -----
    await prisma.ticket.update({
      where: { userId: u1.id },
      data: { checkedInAt: null },
    });
    const results = await Promise.all([
      postCheckIn({ userId: u1.id }, organizerCookie),
      postCheckIn({ userId: u1.id }, organizerCookie),
      postCheckIn({ userId: u1.id }, organizerCookie),
    ]);
    for (const r of results) {
      assert.equal(r.status, 200, 'concurrent check-ins should all be 200');
    }
    const falseCount = results.filter(r => r.json?.already === false).length;
    const trueCount = results.filter(r => r.json?.already === true).length;
    assert.equal(falseCount, 1, 'exactly one call should have already false');
    assert.equal(trueCount, 2, 'exactly two calls should have already true');
    const concurrentTs = results.find(r => r.json?.already === false)?.json?.attendee?.checkedInAt;
    assert.ok(concurrentTs, 'winning call should carry a timestamp');
    for (const r of results) {
      assert.equal(r.json.attendee.checkedInAt, concurrentTs,
        'all concurrent responses should share one timestamp');
    }
    dbTicket = await prisma.ticket.findUnique({ where: { userId: u1.id } });
    assert.equal(dbTicket.checkedInAt.toISOString(), concurrentTs,
      'DB timestamp should equal the concurrent winner timestamp');

    // ----- organizer GET page shows both fixtures -----
    const orgRes = await fetch(`${API}/organizer`, {
      method: 'GET',
      headers: { Cookie: organizerCookie },
    });
    assert.equal(orgRes.status, 200, 'organizer page should return 200');
    const html = await orgRes.text();
    assert.ok(html.includes(u1.name), 'organizer page should include first fixture name');
    assert.ok(html.includes(u2.name), 'organizer page should include second fixture name');
  } finally {
    // Delete exactly the created users; tickets cascade
    if (createdIds.length) {
      await prisma.user.deleteMany({ where: { id: { in: createdIds } } });
    }
    await prisma.$disconnect();
  }
  console.log('PASS');
})();
