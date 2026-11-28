// DISPOSABLE LOCAL FIXTURE check: event branding follows configured name/date.
// MUTATES the disposable seeded demo DB only, restoring exact values afterwards.
// Do not run against production or any real data store.
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: { db: { url: 'file:../.perun/demo-ready.db' } },
});

function removeHtmlComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '');
}

let event;
try {
  event = await prisma.event.findUniqueOrThrow({ where: { slug: 'tech-forward-2027' } });
  const { id, name, date } = event;
  try {
    await prisma.event.update({ where: { id }, data: { name: 'Next Event Forum', date: '2028-01-15' } });

    const res = await fetch('http://localhost:3100/', { redirect: 'error' });
    assert.equal(res.status, 200, `GET / -> ${res.status}`);
    const body = removeHtmlComments(await res.text());

    const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(body);
    assert.ok(h1, 'expected an h1 on the landing page');
    const h1Text = h1[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

    assert.ok(h1Text.includes('Next Event Forum'), `h1 missing configured name: ${h1Text}`);
    assert.ok(body.includes('15 January 2028'), 'page missing formatted configured date');
    assert.ok(!h1Text.includes('TECH FORWARD'), `h1 still shows former name: ${h1Text}`);
  } finally {
    try {
      await prisma.event.update({ where: { id }, data: { name, date } });
    } finally {
      await prisma.$disconnect();
    }
  }
} catch (error) {
  if (event === undefined) await prisma.$disconnect();
  console.error('FAIL event-branding:', error && error.message ? error.message : error);
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  console.log('PASS event branding follows configured name and date');
}
