import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs, buildConfig, runChild, DEFAULT_MODEL, MODELS } from '../scripts/opencode-perun.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

function collect() {
  const chunks = [];
  return { chunks, onLine: (w, t) => { if (t) chunks.push([w, t]); } };
}

test('DEFAULT_MODEL is gpt-oss-120b and exists in MODELS', () => {
  assert.equal(DEFAULT_MODEL, 'gpt-oss-120b');
  assert.ok(Object.prototype.hasOwnProperty.call(MODELS, DEFAULT_MODEL));
});

test('parseArgs: defaults', () => {
  const a = parseArgs([]);
  assert.equal(a.model, DEFAULT_MODEL);
  assert.equal(a.task, null);
  assert.equal(a.input, null);
  assert.equal(a.readOnly, false);
});

test('parseArgs: invalid model rejected', () => {
  assert.throws(() => parseArgs(['--task', 'x', '--model', 'nope']), /unknown model/);
});

test('parseArgs: mutual exclusion task/input', () => {
  assert.throws(() => parseArgs(['--task', 'x', '--input', '.perun/a.md']), /mutually exclusive/);
});

test('parseArgs: repeated flag rejected', () => {
  assert.throws(() => parseArgs(['--read-only', '--read-only']), /repeated flag/);
  assert.throws(() => parseArgs(['--task', 'a', '--task', 'b']), /repeated flag/);
});

test('parseArgs: missing value rejected', () => {
  assert.throws(() => parseArgs(['--task']), /missing value/);
  assert.throws(() => parseArgs(['--task', '--read-only']), /missing value/);
});

test('parseArgs: unknown flag rejected', () => {
  assert.throws(() => parseArgs(['--bogus']), /unknown flag/);
});

test('buildConfig: readOnly denies edit', () => {
  const cfg = buildConfig(here, { readOnly: true });
  assert.equal(cfg.permission.edit['*'], 'deny');
  assert.equal(cfg.permission.edit['src/*.ts'], undefined);
});

test('buildConfig: edit permissions allow src/*.ts', () => {
  const cfg = buildConfig(here, { readOnly: false });
  assert.equal(cfg.permission.edit['src/*.ts'], 'allow');
  assert.equal(cfg.permission.edit['*'], 'deny');
});

test('buildConfig: deny secrets/env', () => {
  const cfg = buildConfig(here, {});
  assert.equal(cfg.permission.read['.env*'], 'deny');
  assert.equal(cfg.permission.read['*secret*'], 'deny');
  assert.equal(cfg.permission.read['*.pem'], 'deny');
  assert.equal(cfg.permission.edit['.env*'], 'deny');
  assert.equal(cfg.permission.edit['*secret*'], 'deny');
  assert.equal(cfg.permission.edit['AGENTS.md'], 'deny');
  assert.equal(cfg.permission.edit['*/AGENTS.md'], 'deny');
});

test('buildConfig: bash/execute/external_directory denied, top deny', () => {
  const cfg = buildConfig(here, {});
  assert.equal(cfg.permission['*'], 'deny');
  assert.equal(cfg.permission.bash, 'deny');
  assert.equal(cfg.permission.execute, 'deny');
  assert.equal(cfg.permission.external_directory, 'deny');
  assert.equal(cfg.permission.task, 'deny');
  assert.equal(cfg.permission.webfetch, 'deny');
  assert.equal(cfg.permission.websearch, 'deny');
});

test('runChild: normal exit echo', async () => {
  const { chunks, onLine } = collect();
  const r = await runChild(process.execPath, ['-e', 'console.log("hello")'], { cwd: here }, '', onLine);
  assert.equal(r.code, 0);
  const joined = chunks.map((c) => c[1]).join('');
  assert.match(joined, /hello/);
});

test('runChild: spawn error handled', async () => {
  const { chunks, onLine } = collect();
  const missing = path.join(here, '__does_not_exist__', 'nope');
  const r = await runChild(missing, [], { cwd: here, timeoutMs: 2000 }, '', onLine);
  assert.ok(r.code !== 0);
  const joined = chunks.map((c) => c[1]).join('');
  assert.match(joined, /failed to spawn|process error/);
});

test('runChild: short timeout returns 124 and kills child', async () => {
  const { onLine } = collect();
  const start = Date.now();
  const r = await runChild(
    process.execPath,
    ['-e', 'setInterval(()=>{},1000)'],
    { cwd: here, timeoutMs: 250 },
    '',
    onLine,
  );
  const elapsed = Date.now() - start;
  assert.equal(r.code, 124);
  assert.ok(elapsed < 5000, `expected fast timeout, got ${elapsed}ms`);
});

test('runChild: redacts key split across chunks', async () => {
  const key = 'SUPERSECRETKEY123';
  // Emit halves in separate writes with a small delay.
  const script = `process.stdout.write('prefix ${key.slice(0, 8)}'); setTimeout(()=>{process.stdout.write('${key.slice(8)} suffix\\n');},50);`;
  const { chunks, onLine } = collect();
  const r = await runChild(process.execPath, ['-e', script], { cwd: here, timeoutMs: 5000 }, key, onLine);
  assert.equal(r.code, 0);
  const joined = chunks.map((c) => c[1]).join('');
  assert.ok(!joined.includes(key), `key should be redacted, got: ${JSON.stringify(joined)}`);
  assert.match(joined, /prefix /);
  assert.match(joined, / suffix/);
  assert.ok(joined.includes('[REDACTED]'));
});

test('runChild: child reads stdin (ignored) and outputs EOF', async () => {
  const { chunks, onLine } = collect();
  const script = "process.stdin.setEncoding('utf8');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write('EOF'));process.stdin.resume();";
  const r = await runChild(process.execPath, ['-e', script], { cwd: here, timeoutMs: 1000 }, '', onLine);
  assert.equal(r.code, 0);
  const joined = chunks.map((c) => c[1]).join('');
  assert.match(joined, /EOF/);
});

test('buildConfig: all MODELS present and agent permissions mirror top level', () => {
  const cfg = buildConfig(here, {});
  const modelKeys = Object.keys(MODELS).sort();
  const providerModelKeys = Object.keys(cfg.provider.perun.models).sort();
  assert.deepStrictEqual(providerModelKeys, modelKeys);
  assert.deepStrictEqual(cfg.agent["perun-worker"].permission, cfg.permission);
});
