import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const valueFlags = new Set(["--prompt", "--input", "--system", "--model", "--max-tokens", "--output"]);
export const help = `PERUN helper (Node.js 22+)
Usage: npm run ai -- [options]
  --prompt TEXT       Prompt directly (or use stdin by default)
  --input FILE        Read a UTF-8 prompt file; - reads stdin
  --system TEXT       Optional instruction for the model
  --model NAME        Override PERUN_MODEL (default: gpt-oss-120b)
  --max-tokens N      Maximum response tokens (default: 1024)
  --output FILE       Save the response, creating parent directories
  --json              Return model, content, and token usage as JSON
  --models            List available model IDs without a completion
  --help              Show this help
Loads .env.perun.local from the repository root. Existing environment values win.
Responses are text for review; the helper never executes generated commands.`;

export function parseArgs(args) {
  const options = { maxTokens: 1024 };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (["--json", "--models", "--help"].includes(flag)) {
      options[flag.slice(2)] = true;
    } else if (valueFlags.has(flag)) {
      const value = args[++i];
      if (value === undefined || value.startsWith("--")) throw new Error(`Missing value for ${flag}.`);
      const name = flag === "--max-tokens" ? "maxTokens" : flag.slice(2);
      if (Object.hasOwn(options, name) && name !== "maxTokens") throw new Error(`Repeated option: ${flag}.`);
      options[name] = value;
    } else {
      throw new Error("Unknown option. Use --help for usage.");
    }
  }
  if (!/^\d+$/.test(String(options.maxTokens)) || Number(options.maxTokens) < 1 || !Number.isSafeInteger(Number(options.maxTokens))) {
    throw new Error("--max-tokens must be a positive integer.");
  }
  options.maxTokens = Number(options.maxTokens);
  if (options.prompt !== undefined && options.input !== undefined) throw new Error("Use either --prompt or --input, not both.");
  if (options.models && (options.prompt !== undefined || options.input !== undefined || options.system !== undefined)) {
    throw new Error("--models cannot be combined with a prompt.");
  }
  return options;
}

function redact(value, key) {
  return typeof value === "string" ? value.replaceAll(key, "[REDACTED]") : value;
}

export async function requestPerun(options, {
  env = process.env,
  fetchImpl = fetch,
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
} = {}) {
  const key = env.PERUN_API_KEY?.trim();
  if (!key) throw new Error("Set PERUN_API_KEY in .env.perun.local or your environment.");
  const base = (env.PERUN_BASE_URL || "https://api.telit-hackathon2026.com/v1").replace(/\/+$/, "");
  let parsedUrl;
  try { parsedUrl = new URL(base); } catch { throw new Error("PERUN_BASE_URL must be a valid HTTPS URL."); }
  if (parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash ||
    (parsedUrl.protocol !== "https:" && !(parsedUrl.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsedUrl.hostname)))) {
    throw new Error("PERUN_BASE_URL must use HTTPS (HTTP is allowed only for local tests).");
  }
  const model = options.model || env.PERUN_MODEL || "gpt-oss-120b";
  const messages = options.system ? [{ role: "system", content: options.system }] : [];
  if (!options.models) {
    if (typeof options.prompt !== "string" || !options.prompt.trim()) throw new Error("The prompt must not be empty.");
    messages.push({ role: "user", content: options.prompt });
  }
  const body = { model, messages, max_tokens: options.maxTokens ?? 1024, stream: false };
  if (model === "gpt-oss-120b") body.reasoning_effort = "low";
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = await fetchImpl(`${base}/${options.models ? "models" : "chat/completions"}`, {
        method: options.models ? "GET" : "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        ...(options.models ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(45_000),
        redirect: "error",
      });
    } catch {
      throw new Error("PERUN connection failed or timed out. Check network access and retry.");
    }
    if ([429, 503].includes(response.status) && attempt < 2) {
      const header = response.headers.get("retry-after");
      const delay = header === null ? 1 : /^\d+(?:\.\d+)?$/.test(header)
        ? Number(header) : Math.max(0, (Date.parse(header) - Date.now()) / 1000);
      if (!Number.isFinite(delay) || delay > 10) {
        await response.body?.cancel();
        throw new Error(`PERUN HTTP ${response.status}: busy; retry later (Retry-After exceeds the automatic wait limit).`);
      }
      await response.body?.cancel();
      await sleep(Math.max(0, delay) * 1000);
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      const detail = response.status === 401 || response.status === 403 ? "check API key and account access"
        : response.status === 429 || response.status === 503 ? "service busy; retry later" : "request failed";
      throw new Error(`PERUN HTTP ${response.status}: ${detail}.`);
    }
    let data;
    try { data = await response.json(); } catch { throw new Error("PERUN returned invalid JSON."); }
    if (options.models) {
      if (!Array.isArray(data?.data)) throw new Error("PERUN returned an invalid model list.");
      return { models: data.data.filter((item) => typeof item?.id === "string").map((item) => redact(item.id, key)) };
    }
    const choice = data?.choices?.[0];
    if (choice?.finish_reason === "length") throw new Error("PERUN response was truncated. Increase --max-tokens or shorten the prompt.");
    if (typeof choice?.message?.content !== "string" || !choice.message.content.trim()) throw new Error("PERUN returned no answer text.");
    const usage = {};
    for (const field of ["prompt_tokens", "completion_tokens", "total_tokens"]) {
      if (typeof data.usage?.[field] === "number" && Number.isFinite(data.usage[field])) usage[field] = data.usage[field];
    }
    return { model: redact(typeof data.model === "string" ? data.model : model, key), content: redact(choice.message.content, key), usage };
  }
}

async function readStdin() {
  let text = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

export async function run(args, dependencies = {}) {
  const options = parseArgs(args);
  if (options.help) return help;
  if (!options.models && options.prompt === undefined) {
    if (options.input && options.input !== "-") {
      try { options.prompt = await readFile(resolve(options.input), "utf8"); }
      catch { throw new Error("Could not read the prompt file."); }
    } else {
      if (process.stdin.isTTY && !dependencies.readStdin) throw new Error("Provide --prompt, --input, or pipe a prompt through stdin.");
      options.prompt = await (dependencies.readStdin || readStdin)();
    }
  }
  const result = await requestPerun(options, dependencies);
  const text = options.json ? JSON.stringify(result, null, 2)
    : options.models ? result.models.join("\n") : result.content;
  if (options.output) {
    try {
      await mkdir(dirname(resolve(options.output)), { recursive: true });
      await writeFile(resolve(options.output), text, "utf8");
    } catch { throw new Error("Could not save the output file."); }
  }
  return text;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    try { process.loadEnvFile(resolve(repoRoot, ".env.perun.local")); }
    catch (error) { if (error.code !== "ENOENT") throw new Error("Could not load .env.perun.local."); }
    process.stdout.write(`${await run(process.argv.slice(2))}\n`);
  } catch (error) {
    const key = process.env.PERUN_API_KEY?.trim();
    const message = error instanceof Error ? error.message : "PERUN helper failed.";
    process.stderr.write(`${key ? redact(message, key) : message}\n`);
    process.exitCode = 1;
  }
}
