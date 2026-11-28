import test from "node:test";
import assert from "node:assert/strict";
import { parseAgentArgs, runAgent, agentCompletion } from "../scripts/perun-agent.mjs";

const options = { maxTurns: 3, maxTokens: 1024, readOnly: false };
const tool = (name, args, id = "call1") => ({ id, type: "function", function: { name, arguments: JSON.stringify(args) } });

test("worker options require a task and enforce cost bounds", () => {
  assert.equal(parseAgentArgs(["--task", "Write tests"]).maxTurns, 6);
  assert.equal(parseAgentArgs(["--input", ".perun/task.md", "--read-only"]).readOnly, true);
  for (const args of [[], ["--task", "x", "--input", "y"], ["--task"], ["--task", "x", "--max-turns", "13"],
    ["--task", "x", "--max-tokens", "99999"], ["--allow-shell"], ["--task", "x", "--task", "y"]]) {
    assert.throws(() => parseAgentArgs(args));
  }
});

test("worker executes a real tool protocol and reports actual edits", async () => {
  let turns = 0;
  const result = await runAgent("Implement a helper", options, {
    workspace: { definitions: [], execute: async (name, args) => {
      assert.equal(name, "write_file"); assert.equal(args.path, "src/lib/example.ts");
      return { path: args.path, written: true };
    } },
    complete: async (messages) => {
      turns++;
      if (turns === 1) return { tool_calls: [tool("write_file", { path: "src/lib/example.ts", content: "export const n = 1;" })] };
      assert.equal(messages.at(-1).role, "tool");
      assert.equal(messages.at(-1).tool_call_id, "call1");
      assert.equal(JSON.parse(messages.at(-1).content).written, true);
      return { content: "Implemented. Tests still needed." };
    },
  });
  assert.deepEqual(result.filesChanged, ["src/lib/example.ts"]);
  assert.equal(result.toolCalls, 1);
  assert.equal(result.turns, 2);
});

test("read-only mode never invokes writes and malformed tool args are returned as errors", async () => {
  let turns = 0;
  let executions = 0;
  await runAgent("Review only", { ...options, readOnly: true }, {
    workspace: { definitions: [], execute: async () => { executions++; } },
    complete: async (messages) => {
      if (++turns === 1) return { tool_calls: [tool("write_file", { path: "src/x.ts", content: "x" })] };
      assert.match(messages.at(-1).content, /Read-only/);
      return { content: "Writing blocked." };
    },
  });
  assert.equal(executions, 0);
  turns = 0;
  await runAgent("Read", options, {
    workspace: { definitions: [], execute: async () => { executions++; } },
    complete: async (messages) => {
      if (++turns === 1) return { tool_calls: [{ id: "a", type: "function", function: { name: "read_file", arguments: "{" } }] };
      assert.match(messages.at(-1).content, /valid JSON/);
      return { content: "Bad arguments handled." };
    },
  });
  assert.equal(executions, 0);
});

test("worker bounds turns, calls, context, and truncated results", async () => {
  const workspace = { definitions: [], execute: async () => ({ error: "Blocked" }) };
  await assert.rejects(runAgent("Task", { ...options, maxTurns: 1 }, { workspace,
    complete: async () => ({ tool_calls: [tool("unknown", {})] }) }), /turn limit/);
  await assert.rejects(runAgent("Task", options, { workspace,
    complete: async () => ({ tool_calls: Array.from({ length: 11 }, (_, i) => tool("read_file", {}, String(i))) }) }), /tool-call limit/);
  const env = { PERUN_API_KEY: "test-key" };
  await assert.rejects(agentCompletion([{ role:"user",content:"x".repeat(300_000) }],[],options,{env}), /context limit/);
  await assert.rejects(agentCompletion([],[],options,{env,fetchImpl:async()=>Response.json({choices:[{finish_reason:"length",message:{content:"partial"}}]})}), /truncated/);
});

test("last turn is reserved for a summary with further tool use disabled", async () => {
  let turns = 0;
  const result = await runAgent("Review code", { ...options, maxTurns: 2 }, {
    workspace: { definitions: [], execute: async () => ({ path: "src/example.ts", content: "export {};" }) },
    complete: async (messages, _tools, currentOptions) => {
      if (++turns === 1) {
        assert.equal(currentOptions.finalTurn, false);
        return { tool_calls: [tool("read_file", { path: "src/example.ts" })] };
      }
      assert.equal(currentOptions.finalTurn, true);
      assert.match(messages.at(-1).content, /Do not request more tools/);
      return { content: "Review finished. No edits." };
    },
  });
  assert.equal(result.turns, 2);
  assert.deepEqual(result.filesChanged, []);
  await agentCompletion([], [], { ...options, finalTurn: true }, { env: { PERUN_API_KEY: "test-key" },
    fetchImpl: async (_url, init) => {
      assert.equal(JSON.parse(init.body).tool_choice, "none");
      return Response.json({ choices: [{ message: { content: "Summary" }, finish_reason: "stop" }] });
    } });
});

test("provider requests use tools without disclosing the key in request bodies or errors", async () => {
  const env = { PERUN_API_KEY: "test-secret-value" };
  await agentCompletion([{role:"user",content:"Write code"}], [{type:"function",function:{name:"read_file"}}], options, {env,
    fetchImpl:async (url,init) => {
      assert.equal(url,"https://api.telit-hackathon2026.com/v1/chat/completions");
      assert.equal(init.headers.Authorization,`Bearer ${env.PERUN_API_KEY}`);
      assert.ok(!init.body.includes(env.PERUN_API_KEY));
      assert.equal(JSON.parse(init.body).tools[0].function.name,"read_file");
      return Response.json({choices:[{message:{content:"Done"},finish_reason:"stop"}]});
    }});
  await assert.rejects(agentCompletion([],[],options,{env,fetchImpl:async()=>new Response(env.PERUN_API_KEY,{status:401})}),
    (error)=>error.message.includes("401")&&!error.message.includes(env.PERUN_API_KEY));
  await assert.rejects(runAgent(`echo ${env.PERUN_API_KEY}`,options,{env,workspace:{definitions:[]}}), /contains the API key/);
});
