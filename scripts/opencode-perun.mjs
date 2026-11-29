// opencode-perun launcher — local OpenCode 1.19.6 binary.
// NOTE: OpenCode permissions are app-level controls for this launcher, NOT an OS sandbox.
// Do not rely on this as a security boundary. Never execute untrusted code.
import { readFile, stat, realpath } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import process from 'node:process';
import { randomUUID } from 'node:crypto';

export const MODELS = {
  'deepseek-v4.1-flash': { context: 262144, output: 8192 },
  'gpt-oss-120b': { context: 131072, output: 8192 },
  'glm-5.3-flash': { context: 262144, output: 8192 },
};
export const DEFAULT_MODEL = 'gpt-oss-120b';
export const VERSION = '1.0.0';
export const BASE_URL = 'https://api.telit-hackathon2026.com/v1';

const HIDDEN = [
  '.env*', '*/.env*', '*.db', '*.sqlite*', '*.pem', '*.key', '*credentials*',
  '*secret*', '.git/*', '*/.git/*', '.perun/*', '*/.perun/*',
  'node_modules/*', '*/node_modules/*', '.next/*', '*/.next/*',
  '.aws/*', '*/.aws/*', '.codex/*', '*/.codex/*', '.agents/*', '*/.agents/*',
  'D:/*', 'd:/*',
];

const EDIT_EXT = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '.md', '.html', '.svg', '.sql', '.txt'];
const EDIT_ROOTS = ['src', 'tests', 'public', 'data'];

const READ_ALLOW = ['*.ts', '*.tsx', '*.js', '*.mjs', '*.json', '*.md', '*.css', '*.prisma'];

const READ_DENY_EXTRA = ['*.p12', '*.pfx', '*token*', '*password*', '*.db*'];

export function parseArgs(argv) {
  const out = { task: null, input: null, readOnly: false, model: DEFAULT_MODEL, help: false, version: false };
  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument: ${a}`);
    if (seen.has(a)) throw new Error(`repeated flag: ${a}`);
    seen.add(a);
    if (a === '--help') { out.help = true; continue; }
    if (a === '--version') { out.version = true; continue; }
    if (a === '--read-only') { out.readOnly = true; continue; }
    if (a === '--task' || a === '--input' || a === '--model') {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`missing value for ${a}`);
      if (a === '--task') out.task = v;
      else if (a === '--input') out.input = v;
      else {
        if (!Object.prototype.hasOwnProperty.call(MODELS, v)) throw new Error(`unknown model: ${v}`);
        out.model = v;
      }
      continue;
    }
    throw new Error(`unknown flag: ${a}`);
  }
  if (out.task !== null && out.input !== null) throw new Error('--task and --input are mutually exclusive');
  return out;
}

function normalizeSlashes(p) {
  return String(p).replaceAll('\\', '/');
}

function norm(abs, p) {
  return normalizeSlashes(path.resolve(abs, p));
}

export function buildConfig(root, { readOnly = false } = {}) {
  const abs = path.resolve(root);
  const edit = { '*': 'deny' };
  if (!readOnly) {
    for (const r of EDIT_ROOTS) {
      for (const ext of EDIT_EXT) {
        const rel = `${r}/*${ext}`;
        edit[rel] = 'allow';
        edit[norm(abs, rel)] = 'allow';
      }
    }
  }
  const read = { '*': 'deny' };
  for (const r of READ_ALLOW) read[r] = 'allow';
  for (const h of HIDDEN) {
    read[h] = 'deny';
    edit[h] = 'deny';
  }
  for (const h of READ_DENY_EXTRA) {
    read[h] = 'deny';
    edit[h] = 'deny';
  }
  // Never write AGENTS.md (readable above, writable never).
  edit['AGENTS.md'] = 'deny';
  edit['*/AGENTS.md'] = 'deny';
  const permission = {
    '*': 'deny',
    read,
    edit,
    todowrite: 'allow',
    external_directory: 'deny',
    bash: 'deny',
    execute: 'deny',
    task: 'deny',
    glob: 'deny',
    grep: 'deny',
    webfetch: 'deny',
    websearch: 'deny',
    lsp: 'deny',
    skill: 'deny',
    question: 'deny',
  };
  const models = {};
  for (const [name, lim] of Object.entries(MODELS)) {
    models[name] = {
      name,
      limit: { context: lim.context, output: lim.output },
    };
  }
  const workerPrompt = [
    'Small scoped coding tasks; read before patch; no secrets, outside paths, D drive, shell, or Git.',
    'Summarize edits and the tests the supervisor must run.',
    'Do not delegate to the legacy PERUN CLI.',
  ].join(' ');
  return {
    $schema: 'https://opencode.ai/config.json',
    autoupdate: false,
    share: 'disabled',
    snapshot: false,
    lsp: false,
    formatter: false,
    default_agent: 'perun-worker',
    enabled_providers: ['perun'],
    provider: {
      perun: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Perun',
        options: {
          apiKey: '{env:PERUN_API_KEY}',
          baseURL: BASE_URL,
        },
        models,
      },
    },
    permission,
    agent: {
      'perun-worker': {
        mode: 'primary',
        description: 'PERUN scoped coding worker',
        prompt: workerPrompt,
        steps: 12,
        permission: structuredClone(permission),
      },
    },
  };
}

async function resolveTaskFile(root, rel) {
  if (typeof rel !== 'string' || rel.length === 0) throw new Error('empty --input');
  if (path.isAbsolute(rel)) throw new Error('absolute input rejected');
  if (rel.includes('\\') || rel.includes(':')) throw new Error('input must be a POSIX relative path');
  if (rel.split('/').some((s) => s === '..' || s === '.')) throw new Error('traversal rejected');
  const perunDir = path.join(root, '.perun');
  const lexical = path.resolve(root, rel);
  const lexRel = path.relative(perunDir, lexical);
  if (lexRel.startsWith('..') || path.isAbsolute(lexRel)) throw new Error('input must live under .perun/');
  const ext = path.extname(lexical).toLowerCase();
  if (ext !== '.txt' && ext !== '.md') throw new Error('input must be .perun/*.txt or .perun/*.md');
  const real = await realpath(lexical);
  const realPerun = await realpath(perunDir);
  const realRel = path.relative(realPerun, real);
  if (realRel.startsWith('..') || path.isAbsolute(realRel)) throw new Error('realpath escapes .perun/');
  const st = await stat(real);
  if (!st.isFile()) throw new Error('input is not a regular file');
  if (st.size > 64 * 1024) throw new Error('input exceeds 64 KiB');
  const text = await readFile(real, 'utf8');
  if (text.length > 64 * 1024) throw new Error('input text exceeds 64 KiB');
  return { file: real, text };
}

function redactChunk(chunk, key) {
  if (!key) return chunk;
  return chunk.split(key).join('[REDACTED]');
}

export function runChild(exe, args, opts, key, onLine) {
  return new Promise((resolve) => {
    const { timeoutMs = 180000, ...spawnOpts } = opts || {};
    let child;
    try {
      child = spawn(exe, args, { ...spawnOpts, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    } catch (err) {
      onLine('stderr', `failed to spawn opencode (missing binary? install OpenCode 1.19.6 at .perun/opencode/opencode.exe)`);
      resolve({ code: 1, error: err });
      return;
    }
    const buffers = { stdout: '', stderr: '' };
    const flush = (which, final) => {
      const text = buffers[which];
      let out = '';
      let consumed = 0;
      const nl = /\r?\n/g;
      let m;
      while ((m = nl.exec(text)) !== null) {
        const line = text.slice(consumed, m.index + m[0].length);
        consumed = m.index + m[0].length;
        out += redactChunk(line, key);
      }
      if (final) {
        out += redactChunk(text.slice(consumed), key);
        buffers[which] = '';
        onLine(which, out);
      } else {
        buffers[which] = text.slice(consumed);
        onLine(which, out);
      }
    };
    let done = false;
    let timer = null;
    let timedOut = false;
    let interrupted = false;
    const killChild = () => {
      try { if (child && child.exitCode === null && !child.killed) child.kill('SIGTERM'); } catch {}
    };
    const onSigInt = () => { interrupted = true; killChild(); };
    const onSigTerm = () => { interrupted = true; killChild(); };
    const cleanup = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      process.removeListener('SIGINT', onSigInt);
      process.removeListener('SIGTERM', onSigTerm);
    };
    if (timeoutMs && timeoutMs > 0) {
      timer = setTimeout(() => { timedOut = true; killChild(); }, timeoutMs);
    }
    process.on('SIGINT', onSigInt);
    process.on('SIGTERM', onSigTerm);
    child.stdout?.on('data', (d) => { buffers.stdout += d.toString('utf8'); flush('stdout', false); });
    child.stderr?.on('data', (d) => { buffers.stderr += d.toString('utf8'); flush('stderr', false); });
    child.on('error', () => {
      onLine('stderr', 'process error\n');
    });
    child.on('close', (code, signal) => {
      if (done) return;
      done = true;
      cleanup();
      flush('stdout', true);
      flush('stderr', true);
      if (timedOut) { resolve({ code: 124 }); return; }
      if (interrupted) { resolve({ code: 130 }); return; }
      resolve({ code: typeof code === 'number' ? code : signal ? 1 : 0 });
    });
  });
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let args;
  try { args = parseArgs(process.argv.slice(2)); }
  catch (e) { process.stderr.write(`error: ${e.message}\n`); return 2; }

  if (args.help) {
    process.stdout.write([
      'opencode-perun launcher (OpenCode 1.19.6 local binary)',
      '',
      'Usage:',
      '  node scripts/opencode-perun.mjs --task "TEXT" [--model NAME] [--read-only]',
      '  node scripts/opencode-perun.mjs --input .perun/task.md [--model NAME] [--read-only]',
      '  node scripts/opencode-perun.mjs --version',
      '  node scripts/opencode-perun.mjs --help',
      '',
      'Models: gpt-oss-120b (default), deepseek-v4.1-flash, glm-5.3-flash',
      'Input files: only .perun/*.txt or .perun/*.md, <=64 KiB',
      'Requires current git branch "simi". PERUN_API_KEY from .env.perun.local (task only).',
      '',
      'NOTE: Permissions are OpenCode app-level controls, NOT an OS sandbox.',
      'Run a smoke check of this script before relying on it.',
    ].join('\n') + '\n');
    return 0;
  }

  const exe = path.join(root, '.perun', 'opencode', 'opencode.exe');

  // Set XDG paths early so even --version uses isolated state.
  const stateRoot = path.join(root, '.perun', 'opencode-runs', randomUUID());
  const baseEnv = {
    ...process.env,
    XDG_DATA_HOME: path.join(stateRoot, 'data'),
    XDG_CONFIG_HOME: path.join(stateRoot, 'config'),
    XDG_CACHE_HOME: path.join(stateRoot, 'cache'),
    XDG_STATE_HOME: path.join(stateRoot, 'state'),
    OPENCODE_DISABLE_MODELS_FETCH: 'true',
    OPENCODE_DISABLE_AUTOUPDATE: 'true',
    OPENCODE_DISABLE_LSP_DOWNLOAD: 'true',
  };

  if (args.version) {
    const r = await runChild(exe, ['--version'], { cwd: root, shell: false, env: baseEnv }, '', (w, t) => {
      if (t) process[w].write(t);
    });
    return r.code;
  }

  // Load .env.perun.local preserving existing environment (process.loadEnvFile semantics).
  try {
    process.loadEnvFile(path.join(root, '.env.perun.local'));
  } catch (e) {
    if (e && e.code !== 'ENOENT') throw new Error('failed to load required local environment');
  }
  const env = { ...process.env, ...Object.fromEntries(Object.entries(baseEnv).filter(([k]) => k.startsWith('XDG_') || k.startsWith('OPENCODE_DISABLE_'))) };

  let task;
  if (args.task !== null) {
    if (typeof args.task !== 'string' || args.task.trim().length === 0) {
      process.stderr.write('error: --task must be non-empty\n');
      return 2;
    }
    task = args.task;
  } else if (args.input !== null) {
    try {
      const { text } = await resolveTaskFile(root, args.input);
      task = text;
    } catch (e) {
      process.stderr.write(`error: ${e.message}\n`);
      return 2;
    }
  } else {
    process.stderr.write('error: provide --task or --input\n');
    return 2;
  }

  if (task.trim().length === 0) {
    process.stderr.write('error: task must be non-empty\n');
    return 2;
  }
  if (Buffer.byteLength(task, 'utf8') > 64 * 1024) {
    process.stderr.write('error: task exceeds 64 KiB\n');
    return 2;
  }

  const apiKey = env.PERUN_API_KEY;
  if (!apiKey) {
    process.stderr.write('error: PERUN_API_KEY missing (from .env.perun.local or environment)\n');
    return 2;
  }
  if (task.includes(apiKey)) {
    process.stderr.write('error: task text contains the current API key; refusing to send\n');
    return 2;
  }

  try {
    const branch = execFileSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).trim();
    if (branch !== 'simi') {
      process.stderr.write(`error: current git branch is "${branch}", expected "simi"\n`);
      return 2;
    }
  } catch {
    process.stderr.write('error: cannot verify git branch\n');
    return 2;
  }

  env.OPENCODE_CONFIG_CONTENT = JSON.stringify(buildConfig(root, { readOnly: args.readOnly }));

  const runArgs = [
    'run', '--pure', '--agent', 'perun-worker',
    '--model', `perun/${args.model}`,
    '--format', 'json', task,
  ];
  const r = await runChild(
    exe, runArgs,
    { cwd: root, shell: false, env },
    apiKey,
    (w, t) => { if (t) process[w].write(t); },
  );
  return r.code;
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  main().then((code) => { process.exitCode = code; }).catch(() => {
    process.stderr.write('fatal: launcher failure (see notes; environment content suppressed)\n');
    process.exitCode = 1;
  });
}

