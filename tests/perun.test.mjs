import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs, requestPerun, run } from "../scripts/perun.mjs";

const env = { PERUN_API_KEY: "test-secret-never-print" };
const response = (content = "Hello", extra = {}) => Response.json({
  model: "gpt-oss-120b", choices: [{ message: { content }, finish_reason: "stop" }],
  usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5, ignored: "secret" }, ...extra,
});
const dependencies = { env, fetchImpl: async () => response() };

test("CLI validates options and input conflicts", () => {
  assert.deepEqual(parseArgs(["--model", "glm-5.3-flash", "--max-tokens", "64", "--json"]), { maxTokens: 64, model: "glm-5.3-flash", json: true });
  for (const args of [["--unknown"], ["--prompt"], ["--max-tokens", "0"], ["--max-tokens", "2.5"],
    ["--max-tokens", "NaN"], ["--prompt", "a", "--input", "b"], ["--models", "--prompt", "a"]]) {
    assert.throws(() => parseArgs(args));
  }
});

test("completion uses key only in authorization and a bounded request", async () => {
  const result = await requestPerun({ prompt: "Draft an event reminder", system: "Be brief", maxTokens: 64 }, {
    env,
    fetchImpl: async (url, init) => {
      assert.equal(url, "https://api.telit-hackathon2026.com/v1/chat/completions");
      assert.equal(init.headers.Authorization, `Bearer ${env.PERUN_API_KEY}`);
      const body = JSON.parse(init.body);
      assert.equal(body.max_tokens, 64);
      assert.equal(body.reasoning_effort, "low");
      assert.equal(body.stream, false);
      assert.equal(body.messages[0].role, "system");
      assert.ok(!init.body.includes(env.PERUN_API_KEY));
      assert.equal(init.redirect, "error");
      return response();
    },
  });
  assert.deepEqual(result, { model: "gpt-oss-120b", content: "Hello", usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } });
});

test("missing key, blank prompts, unsafe URLs, and provider errors fail safely", async () => {
  await assert.rejects(requestPerun({ prompt: "Hi" }, { env: {} }), /PERUN_API_KEY/);
  await assert.rejects(requestPerun({ prompt: "  " }, dependencies), /empty/);
  await assert.rejects(requestPerun({ prompt: "Hi" }, { ...dependencies, env: { ...env, PERUN_BASE_URL: "http://example.com/v1" } }), /HTTPS/);
  const calls = { ...dependencies, fetchImpl: async () => new Response(env.PERUN_API_KEY, { status: 401 }) };
  await assert.rejects(requestPerun({ prompt: "Hi" }, calls), (error) => error.message.includes("401") && !error.message.includes(env.PERUN_API_KEY));
  await assert.rejects(requestPerun({ prompt: "Hi" }, { ...dependencies, fetchImpl: async () => { throw new Error(env.PERUN_API_KEY); } }), /connection failed/);
});

test("model overrides and custom HTTPS base URLs preserve provider compatibility", async () => {
  await requestPerun({ prompt: "Review this function", model: "glm-5.3-flash" }, {
    env: { ...env, PERUN_BASE_URL: "https://example.com/v1/", PERUN_MODEL: "deepseek-v4.1-flash" },
    fetchImpl: async (url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(url, "https://example.com/v1/chat/completions");
      assert.equal(body.model, "glm-5.3-flash");
      assert.equal(body.reasoning_effort, undefined);
      return response("Review complete", { model: "glm-5.3-flash" });
    },
  });
});

test("retries busy responses at most twice and honors short Retry-After", async () => {
  let calls = 0;
  const waits = [];
  const result = await requestPerun({ prompt: "Hi" }, {
    env, sleep: async (ms) => waits.push(ms), fetchImpl: async () => ++calls < 3
      ? new Response("busy", { status: 429, headers: { "Retry-After": "2" } }) : response(),
  });
  assert.equal(result.content, "Hello");
  assert.equal(calls, 3);
  assert.deepEqual(waits, [2000, 2000]);
  calls = 0;
  await assert.rejects(requestPerun({ prompt: "Hi" }, { env, sleep: async () => {}, fetchImpl: async () => {
    calls++; return new Response("busy", { status: 503 });
  } }), /503/);
  assert.equal(calls, 3);
  await assert.rejects(requestPerun({ prompt: "Hi" }, { env, fetchImpl: async () => new Response("busy", { status: 503, headers: { "Retry-After": "60" } }) }), /wait limit/);
});

test("truncated, empty, and malformed successful responses are not silent successes", async () => {
  for (const [fetchImpl, message] of [
    [async () => response("Partial", { choices: [{ message: { content: "Partial" }, finish_reason: "length" }] }), /truncated/],
    [async () => response(" "), /no answer/],
    [async () => new Response("not json"), /invalid JSON/],
  ]) await assert.rejects(requestPerun({ prompt: "Hi" }, { env, fetchImpl }), message);
});

test("JSON and model lists expose no provider metadata or echoed key", async () => {
  const text = await run(["--prompt", "Hi", "--json"], { env, fetchImpl: async () => response(`Echo ${env.PERUN_API_KEY}`) });
  const result = JSON.parse(text);
  assert.equal(result.content, "Echo [REDACTED]");
  assert.equal(result.usage.ignored, undefined);
  assert.ok(!text.includes(env.PERUN_API_KEY));
  let method;
  const models = await run(["--models"], { env, fetchImpl: async (_url, init) => {
    method = init.method; return Response.json({ data: [{ id: "gpt-oss-120b", private: "ignored" }] });
  } });
  assert.equal(method, "GET");
  assert.equal(models, "gpt-oss-120b");
  assert.match(await run(["--help"], { env: {} }), /Usage:/);
});

test("UTF-8 files, stdin, and nested output paths work", async () => {
  const directory = await mkdtemp(join(tmpdir(), "daypath-perun-test-"));
  try {
    const input = join(directory, "prompt.txt");
    const output = join(directory, "nested", "answer.txt");
    await writeFile(input, "Napíš pozvánku", "utf8");
    await run(["--input", input, "--output", output], { env, fetchImpl: async (_url, init) => {
      assert.equal(JSON.parse(init.body).messages[0].content, "Napíš pozvánku"); return response("Ahoj");
    } });
    assert.equal(await readFile(output, "utf8"), "Ahoj");
    assert.equal(await run([], { ...dependencies, readStdin: async () => "Hello from stdin" }), "Hello");
    await assert.rejects(run(["--input", join(directory, "missing")], dependencies), /prompt file/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
