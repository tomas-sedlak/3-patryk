// Disposable fixture only. The server MUST use the same .perun/demo-ready.db
// database; this script restores the original event row in a finally block.
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';

const BASE = 'http://localhost:3100';
const SLUG = 'tech-forward-2027';
const prisma = new PrismaClient({ datasources: { db: { url: 'file:../.perun/demo-ready.db' } } });

async function login(role) {
  const res = await fetch(`${BASE}/api/auth/magic`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ demoEmail: `${role}@daypath.dev` }),
  });
  assert.equal(res.status, 200, `login ${role} status`);
  const raw = res.headers.get('set-cookie');
  assert.ok(raw, `login ${role} cookie`);
  return raw.split(';')[0];
}

async function patchRaw(path, cookie, body) {
  return fetch(`${BASE}${path}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body,
  });
}

async function patch(path, cookie, obj) {
  return patchRaw(path, cookie, JSON.stringify(obj));
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '');
}

const innerHTML = (html) => stripComments(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const hasText = (html, text) => new RegExp(escapeRe(text), 'i').test(innerHTML(html));

const original = await prisma.event.findUniqueOrThrow({ where: { slug: SLUG } });
const origJSON = JSON.parse(original.config || '{}');
const { name, date, timezone, mapImage, config } = original;
const valid = { name: 'Organizer Config Check', date: '2028-01-15', timezone: 'Europe/Budapest', mapImage: '/icons/icon.svg' };

try {
  const [anon, attendee, staff, organizer] = await Promise.all(['x', 'attendee', 'staff', 'organizer'].map(
    (r) => (r === 'x' ? Promise.resolve(null) : login(r)),
  ));

  assert.equal((await patch('/api/organizer/event', anon, valid)).status, 403, 'anon');
  assert.equal((await patch('/api/organizer/event', attendee, valid)).status, 403, 'attendee');
  assert.equal((await patch('/api/organizer/event', staff, valid)).status, 403, 'staff');
  assert.equal((await patchRaw('/api/organizer/event', organizer, '{"name":')).status, 400, 'malformed');

  const invalidDates = ['2027-02-30', '2028-01-15', '2028-01-15'];
  const invalidTz = ['Europe/Budapest', 'Invalid/Zone', 'Europe/Budapest'];
  const invalidMap = ['/icons/icon.svg', '/icons/icon.svg', 'https://example.com/a.svg'];
  for (let i = 0; i < 3; i++) {
    const body = { ...valid, date: invalidDates[i], timezone: invalidTz[i], mapImage: invalidMap[i] };
    assert.equal((await patch('/api/organizer/event', organizer, body)).status, 400, `invalid case ${i}`);
  }

  const [{ _count: _s }, { _count: _v }, { _count: _t }, { _count: _k }, { _count: _u }] = await Promise.all([
    prisma.session.aggregate({ _count: true }),
    prisma.venue.aggregate({ _count: true }),
    prisma.eventTask.aggregate({ _count: true }),
    prisma.ticket.aggregate({ _count: true }),
    prisma.user.aggregate({ _count: true }),
  ]);
  const before = { sessions: _s, venues: _v, tasks: _t, tickets: _k, users: _u };

  const saveRes = await patch('/api/organizer/event', organizer, valid);
  assert.equal(saveRes.status, 200, 'save status');
  const saveBody = await saveRes.json();
  assert.deepEqual(Object.keys(saveBody.event || {}).sort(), ['date', 'mapImage', 'name', 'timezone'], 'response keys');

  const saved = await prisma.event.findUniqueOrThrow({ where: { slug: SLUG } });
  assert.equal(saved.slug, SLUG, 'slug unchanged');
  assert.equal(saved.id, original.id, 'same id');
  const savedJSON = JSON.parse(saved.config || '{}');
  for (const field of ['name', 'date', 'timezone', 'mapImage']) {
    assert.equal(saved[field], valid[field], `saved field ${field}`);
    assert.equal(savedJSON[field], valid[field], `saved config field ${field}`);
  }
  const configKeys = Object.keys(origJSON).filter((k) => !['name', 'date', 'timezone', 'mapImage'].includes(k));
  for (const k of configKeys) {
    assert.deepEqual(savedJSON[k], origJSON[k], `config key ${k}`);
  }
  assert.notEqual(JSON.stringify(savedJSON), JSON.stringify(origJSON), 'config should change');

  const [{ _count: _s2 }, { _count: _v2 }, { _count: _t2 }, { _count: _k2 }, { _count: _u2 }] = await Promise.all([
    prisma.session.aggregate({ _count: true }),
    prisma.venue.aggregate({ _count: true }),
    prisma.eventTask.aggregate({ _count: true }),
    prisma.ticket.aggregate({ _count: true }),
    prisma.user.aggregate({ _count: true }),
  ]);
  assert.deepEqual({ sessions: _s2, venues: _v2, tasks: _t2, tickets: _k2, users: _u2 }, before, 'counts unchanged');

  const landing = await fetch(`${BASE}/`);
  assert.equal(landing.status, 200, 'landing');
  const landingHTML = stripComments(await landing.text());
  assert.ok(hasText(landingHTML, 'Organizer Config Check'), 'landing shows new name');
  assert.ok(hasText(landingHTML, '15 January 2028'), 'landing formatted date');

  const ticket = await fetch(`${BASE}/api/ticket`, { headers: { cookie: attendee } });
  assert.equal(ticket.status, 200, 'ticket');
  const ticketBody = await ticket.json();
  assert.equal(ticketBody.event.name, valid.name, 'ticket name');
  assert.equal(ticketBody.event.date, valid.date, 'ticket date');

  const map = await fetch(`${BASE}/map`, { headers: { cookie: attendee } });
  assert.equal(map.status, 200, 'map');
  const mapHTML = stripComments(await map.text());
  assert.ok(mapHTML.includes(valid.mapImage), 'map image path');

  const recap = await fetch(`${BASE}/recap`, { headers: { cookie: attendee } });
  assert.equal(recap.status, 200, 'recap');
  const recapHTML = stripComments(await recap.text());
  assert.ok(hasText(recapHTML, 'Organizer Config Check'), 'recap name');

  await prisma.event.update({ where: { id: original.id }, data: { config: 'not-json' } });
  assert.equal((await patch('/api/organizer/event', organizer, valid)).status, 409, 'fixture conflict');
  const fixture = await prisma.event.findUniqueOrThrow({ where: { id: original.id } });
  assert.equal(fixture.name, valid.name, 'name unchanged after 409');
} finally {
  try {
    await prisma.event.update({ where: { id: original.id }, data: { name, date, timezone, mapImage, config } });
  } finally {
    await prisma.$disconnect();
  }
}

console.log('PASS');
