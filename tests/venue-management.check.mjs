import assert from 'assert/strict';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';

const BASE = 'http://localhost:3100';
const prisma = new PrismaClient({ datasources: { db: { url: 'file:../.perun/demo-ready.db' } } });
const ownVenueIds = [];
const ownSessionIds = [];

async function login(role) {
  const res = await fetch(`${BASE}/api/auth/magic`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ demoEmail: `${role}@daypath.dev` }),
  });
  assert.equal(res.status, 200, `login ${role} failed`);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  assert.ok(cookie.includes('='), `no cookie for ${role}`);
  return cookie;
}

function call(method, body, cookie) {
  const headers = { 'content-type': 'application/json' };
  if (cookie) headers.cookie = cookie;
  return fetch(`${BASE}/api/organizer/venues`, {
    method,
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }).then(async (res) => ({ status: res.status, json: await res.json().catch(() => null) }));
}

async function main() {
  const event = await prisma.event.findFirstOrThrow();
  const attendee = await login('attendee');
  const staff = await login('staff');
  const organizer = await login('organizer');

  const validBody = { id: 'main', eventId: 'bad', name: ` Synthetic Room ${randomUUID()} `, mapX: 0, mapY: 100 };

  for (const [label, cookie] of [['anonymous', null], ['attendee', attendee], ['staff', staff]]) {
    for (const method of ['POST', 'PATCH']) {
      const r = await call(method, method === 'POST' ? validBody : { ...validBody, id: 'any' }, cookie);
      assert.equal(r.status, 403, `${label} ${method} should be 403`);
      assert.equal(r.json?.venue, undefined, `${label} ${method} leaked venue`);
    }
  }

  const malformed = await call('POST', '{"name": bad json', organizer);
  assert.equal(malformed.status, 400, 'malformed body should be 400');

  const invalid = [
    { ...validBody, name: '' },
    { ...validBody, name: '   ' },
    { ...validBody, name: 'x'.repeat(121) },
    { ...validBody, mapX: '10' },
    { ...validBody, mapX: null },
    { ...validBody, mapY: null },
    { ...validBody, mapX: -1 },
    { ...validBody, mapY: 101 },
  ];
  for (const body of invalid) {
    const r = await call('POST', body, organizer);
    assert.equal(r.status, 400, `invalid body should be 400: ${JSON.stringify(body).slice(0, 120)}`);
  }

  const created = await call('POST', validBody, organizer);
  assert.equal(created.status, 201, `valid POST failed: ${JSON.stringify(created.json)}`);
  const first = created.json.venue;
  ownVenueIds.push(first.id);
  assert.notEqual(first.id, 'main');
  assert.equal(first.name, validBody.name.trim());
  assert.equal(first.mapX, 0);
  assert.equal(first.mapY, 100);
  assert.deepEqual(Object.keys(first).sort(), ['id', 'mapX', 'mapY', 'name']);
  const firstRow = await prisma.venue.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(firstRow.eventId, event.id);

  const beforeDup = await prisma.venue.count({ where: { eventId: event.id } });
  const dup = await call('POST', { ...validBody, id: undefined, name: `  ${validBody.name.toUpperCase()}  ` }, organizer);
  assert.equal(dup.status, 409, 'case-insensitive whitespace duplicate should be 409');
  const afterDup = await prisma.venue.count({ where: { eventId: event.id } });
  assert.equal(afterDup, beforeDup, 'duplicate must not change count');

  const second = await call('POST', { name: ` Synthetic Room Two ${randomUUID()} `, mapX: null, mapY: null }, organizer);
  assert.equal(second.status, 201, `second own room failed: ${JSON.stringify(second.json)}`);
  const secondVenue = second.json.venue;
  ownVenueIds.push(secondVenue.id);
  assert.notEqual(secondVenue.id, first.id);
  assert.equal(secondVenue.mapX, null);
  assert.equal(secondVenue.mapY, null);

  const newName = `Renamed Room ${randomUUID()}`;
  const patched = await call('PATCH', { id: first.id, name: newName, mapX: 85, mapY: 15 }, organizer);
  assert.equal(patched.status, 200, `PATCH failed: ${JSON.stringify(patched.json)}`);
  assert.equal(patched.json.venue.id, first.id);
  assert.deepEqual(Object.keys(patched.json.venue).sort(), ['id', 'mapX', 'mapY', 'name']);
  const patchedRow = await prisma.venue.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(patchedRow.mapX, 85);
  assert.equal(patchedRow.mapY, 15);
  assert.equal(patchedRow.name, newName);

  const dupPatch = await call(
    'PATCH',
    { id: secondVenue.id, name: ` ${newName.trim().toUpperCase()} `, mapX: null, mapY: null },
    organizer,
  );
  assert.equal(dupPatch.status, 409, 'duplicate PATCH should be 409');
  const secondRow = await prisma.venue.findUniqueOrThrow({ where: { id: secondVenue.id } });
  assert.equal(secondRow.name, secondVenue.name, 'second room renamed despite conflict');
  assert.equal(secondRow.mapX, secondVenue.mapX, 'second room coords changed despite conflict');
  assert.equal(secondRow.mapY, secondVenue.mapY, 'second room coords changed despite conflict');

  const unknown = await call('PATCH', { id: randomUUID(), name: `Ghost ${randomUUID()}`, mapX: null, mapY: null }, organizer);
  assert.equal(unknown.status, 404, 'unknown id should be 404');
  for (const body of [
    { name: `No Id ${randomUUID()}`, mapX: null, mapY: null },
    { id: '', name: `Empty ${randomUUID()}`, mapX: null, mapY: null },
  ]) {
    const r = await call('PATCH', body, organizer);
    assert.equal(r.status, 400, 'missing/empty id should be 400');
  }

  const sessionId = randomUUID();
  const sessionTitle = 'Synthetic linked room session';
  const createdSession = await prisma.session.create({
    data: {
      id: sessionId,
      title: sessionTitle,
      start: '18:00',
      end: '19:00',
      venueId: first.id,
      eventId: event.id,
    },
  });
  ownSessionIds.push(createdSession.id);

  const finalName = `Final Room ${randomUUID()}`;
  const finalPatch = await call('PATCH', { id: first.id, name: finalName, mapX: 30, mapY: 40 }, organizer);
  assert.equal(finalPatch.status, 200, `final PATCH failed: ${JSON.stringify(finalPatch.json)}`);
  const linked = await prisma.session.findUniqueOrThrow({ where: { id: sessionId }, include: { venue: true } });
  assert.ok(linked.venue, 'session venue not included');
  assert.equal(linked.venue.id, first.id);
  assert.equal(linked.venue.name, finalName);
  assert.equal(linked.venue.mapX, 30);
  assert.equal(linked.venue.mapY, 40);

  const attendeeMap = await fetch(`${BASE}/map`, { headers: { cookie: attendee } });
  assert.equal(attendeeMap.status, 200, 'attendee /map should be 200');
  const attendeeHtml = await attendeeMap.text();
  assert.ok(attendeeHtml.includes(finalName), 'attendee /map should show renamed room');

  const organizerView = await fetch(`${BASE}/organizer`, { headers: { cookie: organizer } });
  assert.equal(organizerView.status, 200, 'organizer page should be 200');
  const organizerHtml = await organizerView.text();
  assert.ok(organizerHtml.includes(finalName), 'organizer page should show renamed room');

  console.log('PASS venue-management: auth403 POST/PATCH anon/attendee/staff; malformed/invalid 400; create 201 trim/coords/DB event; dup409 count stable; patch 200/conflict409; unknown404 empty400; session venue linked updated; /map & /organizer show rename');
}

main()
  .catch((err) => {
    console.error('FAIL venue-management:', err?.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (ownSessionIds.length) {
        await prisma.session.deleteMany({ where: { id: { in: ownSessionIds } } });
      }
      if (ownVenueIds.length) {
        await prisma.venue.deleteMany({ where: { id: { in: ownVenueIds } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });
