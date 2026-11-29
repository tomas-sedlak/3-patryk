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

/** Helper to POST a session. Accepts body object or raw string. */
async function postSession(body, cookie) {
  const res = await fetch(`${API}/api/organizer/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, json, raw: text };
}

/** Helper to PATCH a session (update). */
async function patchSession(body, cookie) {
  const res = await fetch(`${API}/api/organizer/sessions`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, json, raw: text };
}

(async () => {
  const createdVenueIds = [];
  const createdSessionIds = [];
  try {
    // ----- fetch an existing event -----
    const event = await prisma.event.findFirst();
    assert.ok(event, 'No event found in DB');

    // ----- create two synthetic venues under this event -----
    const venue1 = await prisma.venue.create({
      data: { id: randomUUID(), name: 'Synthetic Venue 1', eventId: event.id },
    });
    createdVenueIds.push(venue1.id); // record immediately
    const venue2 = await prisma.venue.create({
      data: { id: randomUUID(), name: 'Synthetic Venue 2', eventId: event.id },
    });
    createdVenueIds.push(venue2.id);

    // ----- logins -----
    const { cookie: organizerCookie } = await login('organizer');
    const { cookie: attendeeCookie } = await login('attendee');
    const { cookie: staffCookie } = await login('staff');

    // ----- anonymous (no cookie) -----
    let resp = await postSession({ title: 'X', start: '12:00', end: '13:00', venueId: venue1.id }, '');
    assert.equal(resp.status, 403, 'anonymous should get 403');

    // ----- attendee and staff forbidden -----
    resp = await postSession({ title: 'X', start: '12:00', end: '13:00', venueId: venue1.id }, attendeeCookie);
    assert.equal(resp.status, 403, 'attendee should get 403');
    resp = await postSession({ title: 'X', start: '12:00', end: '13:00', venueId: venue1.id }, staffCookie);
    assert.equal(resp.status, 403, 'staff should get 403');

    // ----- malformed JSON -----
    resp = await postSession('{', organizerCookie);
    assert.equal(resp.status, 400, 'malformed JSON should be 400');

    // ----- invalid bodies -----
    const badBodies = [
      null,
      [],
      {},
      { title: 1, start: '10:00', end: '11:00', venueId: venue1.id },
      { title: '', start: '10:00', end: '11:00', venueId: venue1.id },
      { title: '   ', start: '10:00', end: '11:00', venueId: venue1.id },
      { title: 'A'.repeat(201), start: '10:00', end: '11:00', venueId: venue1.id },
      // invalid times
      { title: 'Bad', start: '24:00', end: '01:00', venueId: venue1.id },
      { title: 'Bad2', start: '10:00', end: '10:00', venueId: venue1.id },
      { title: 'Bad3', start: '11:00', end: '10:00', venueId: venue1.id },
    ];
    for (const bad of badBodies) {
      resp = await postSession(bad, organizerCookie);
      assert.equal(resp.status, 400, `invalid payload ${JSON.stringify(bad)} should be 400`);
    }

    // ----- unknown room (venue not belonging to event) -----
    const unknownVenueId = randomUUID();
    resp = await postSession({ title: 'X', start: '12:00', end: '13:00', venueId: unknownVenueId }, organizerCookie);
    assert.equal(resp.status, 400, 'unknown room should be 400');


    // ----- valid creation -----
    const validBody = { title: '  My Session  ', start: '14:00', end: '15:00', venueId: venue1.id, id: 'main' };
    resp = await postSession(validBody, organizerCookie);
    assert.equal(resp.status, 201, 'valid session creation should be 201');
    const sess = resp.json?.session;
    assert.ok(sess, 'response missing session');
    assert.notEqual(sess.id, 'main', 'session id should not be client id');
    assert.equal(sess.title, 'My Session', 'title should be trimmed');
    // verify DB fields not present in response
    const dbSess = await prisma.session.findUniqueOrThrow({ where: { id: sess.id } });
    assert.equal(dbSess.eventId, event.id, 'eventId should match DB event');
    assert.equal(dbSess.venueId, venue1.id, 'venueId should match created venue');
    assert.equal(sess.venueName, venue1.name, 'venueName should be correct');
    assert.equal(dbSess.parallelGroup, null, 'parallelGroup should be null');
    assert.equal(sess.picks, 0, 'picks count should be 0');
    assert.equal(sess.checkIns, 0, 'checkIns count should be 0');
    createdSessionIds.push(sess.id);

    // ----- conflict: overlapping time same venue -----
    const conflictBody = { title: 'Overlap', start: '14:30', end: '15:30', venueId: venue1.id };
    resp = await postSession(conflictBody, organizerCookie);
    assert.equal(resp.status, 409, 'overlap conflict should be 409');
    assert.ok(resp.json?.error?.includes('My Session'), 'conflict error should mention My Session');
    // ensure count unchanged
    let count = await prisma.session.count({ where: { venueId: venue1.id } });
    assert.equal(count, 1, 'session count should remain 1 after conflict');

    // ----- conflict: containment -----
    resp = await postSession({ title: 'Contained', start: '14:10', end: '14:20', venueId: venue1.id }, organizerCookie);
    assert.equal(resp.status, 409, 'containment conflict should be 409');
    count = await prisma.session.count({ where: { venueId: venue1.id } });
    assert.equal(count, 1, 'session count should remain 1 after containment conflict');

    // ----- same time other room (should succeed) -----
    resp = await postSession({ title: 'OtherRoom', start: '14:00', end: '15:00', venueId: venue2.id }, organizerCookie);
    assert.equal(resp.status, 201, 'same time other room should succeed');
    createdSessionIds.push(resp.json.session.id);
    count = await prisma.session.count({ where: { venueId: venue2.id } });
    assert.equal(count, 1, 'other room should have one session');

    // ----- adjacent time same venue (should succeed) -----
    resp = await postSession({ title: 'Adj', start: '15:00', end: '16:00', venueId: venue1.id }, organizerCookie);
    assert.equal(resp.status, 201, 'adjacent session should succeed');
    createdSessionIds.push(resp.json.session.id);
    count = await prisma.session.count({ where: { venueId: venue1.id } });
    assert.equal(count, 2, 'venue1 should now have two sessions');

    // ----- PATCH update title (no overlap) -----
    const sessionToUpdate = createdSessionIds[0]; // the first valid session
    const patchResp = await patchSession({ id: sessionToUpdate, title: 'Renamed', start: '14:00', end: '15:00', venueId: venue1.id }, organizerCookie);
    assert.equal(patchResp.status, 200, 'PATCH update should succeed');
    assert.equal(patchResp.json.session.title, 'Renamed', 'title should be updated');

    // ----- agenda pages show updated title for organizer and attendee -----
    const agendaOrg = await fetch(`${API}/agenda`, { headers: { Cookie: organizerCookie } });
    assert.equal(agendaOrg.status, 200, 'organizer agenda page should be 200');
    const agendaOrgHtml = await agendaOrg.text();
    assert.ok(agendaOrgHtml.includes('Renamed'), 'organizer agenda should contain updated title');

    const agendaAtt = await fetch(`${API}/agenda`, { headers: { Cookie: attendeeCookie } });
    assert.equal(agendaAtt.status, 200, 'attendee agenda page should be 200');
    const agendaAttHtml = await agendaAtt.text();
    assert.ok(agendaAttHtml.includes('Renamed'), 'attendee agenda should contain updated title');

  } finally {
    // Clean up sessions created under our synthetic venues first
    try {
      if (createdVenueIds.length) {
        await prisma.session.deleteMany({ where: { venueId: { in: createdVenueIds } } });
      }
    } catch (e) {
      console.error('Error cleaning sessions:', e);
    }
    // Then delete synthetic venues
    try {
      if (createdVenueIds.length) {
        await prisma.venue.deleteMany({ where: { id: { in: createdVenueIds } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  }
  console.log('PASS');
})();