import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWorkspaceTools } from "../scripts/perun-agent-tools.mjs";

async function fixture(fn) {
  const tempRoot = tmpdir();
  if (/^d:/i.test(tempRoot)) throw new Error("Tests cannot access the excluded drive.");
  const root = await mkdtemp(join(tempRoot, "daypath-agent-tools-"));
  try {
    await mkdir(join(root, "src"));
    await writeFile(join(root, "src", "hello.ts"), "export const hello = 'Ahoj';");
    await fn(await createWorkspaceTools(root), root);
  } finally { await rm(root, { recursive: true, force: true }); }
}

test("workspace tools expose only bounded file operations", async () => fixture(async ({ definitions, execute }) => {
  assert.deepEqual(definitions.map((entry) => entry.function.name), ["list_files", "read_file", "write_file"]);
  assert.ok((await execute("shell", { command: "whoami" })).error);
  assert.ok((await execute("read_file", null)).error);
  assert.ok((await execute("write_file", [])).error);
  assert.ok((await execute("write_file", { path: "src/file.ts", content: 4 })).error);
}));

test("paths cannot traverse, use drive or absolute paths, ADS, or Windows device aliases", async () => fixture(async ({ execute }) => {
  for (const path of ["../outside.txt", "src/../../outside.txt", "/etc/passwd", "C:\\outside.txt", "D:\\file.txt", "\\\\server\\share", "src/a.ts:secret", "src/../a.ts", "src/NUL.txt", "src/file.ts.", "src/file.ts ", "", "src/\0file"]) {
    for (const name of ["read_file", "write_file", "list_files"]) {
      assert.ok((await execute(name, { path, content: "bad" })).error, `${name} should reject ${JSON.stringify(path)}`);
    }
  }
}));

test("secret and generated paths cannot be read or listed", async () => fixture(async ({ execute }, root) => {
  for (const dir of [".git", ".aws", ".codex", ".agents", "node_modules", ".next", ".perun"]) {
    await mkdir(join(root, dir));
    await writeFile(join(root, dir, "private.txt"), "private");
    assert.ok((await execute("read_file", { path: `${dir}/private.txt` })).error);
    assert.ok((await execute("list_files", { path: dir })).error);
  }
  for (const filename of [".env", ".env.local", ".env.example", "account.pem", "private.key", "login.p12", "credentials.json", "api_key.txt", "id_rsa", "auth.json", "cookies.json", "storageState.json", "attendees.db", "event.sqlite", "event.sqlite3-wal", "image.png"]) {
    await writeFile(join(root, filename), "private");
    assert.ok((await execute("read_file", { path: filename })).error);
  }
  await writeFile(join(root, "package-lock.json"), "{}");
  assert.equal((await execute("read_file", { path: "package-lock.json" })).content, "{}");
  const result = await execute("list_files", {});
  assert.deepEqual(result.files, ["package-lock.json", "src/hello.ts"]);
}));

test("writes are confined to allowed source roots and text extensions", async () => fixture(async ({ execute }, root) => {
  for (const path of ["src/nested/example.ts", "tests/example.mjs", "public/logo.svg", "data/event.json"]) {
    const result = await execute("write_file", { path, content: "Ahoj 🌍" });
    assert.equal(result.written, true, JSON.stringify(result));
    assert.equal(result.bytes, Buffer.byteLength("Ahoj 🌍"));
    assert.equal(await readFile(join(root, path), "utf8"), "Ahoj 🌍");
  }
  for (const path of ["package.json", "scripts/exploit.mjs", "src/AGENTS.md", "src/nested/agents.md", "src/a.exe", "src/.env.local", "src/keys.json"]) {
    assert.ok((await execute("write_file", { path, content: "bad" })).error);
  }
  assert.equal((await execute("read_file", { path: "src/hello.ts" })).content, "export const hello = 'Ahoj';");
}));

test("file sizes and list limits are enforced", async () => fixture(async ({ execute }, root) => {
  await writeFile(join(root, "src", "large.txt"), "a".repeat(128 * 1024 + 1));
  assert.ok((await execute("read_file", { path: "src/large.txt" })).error);
  assert.ok((await execute("write_file", { path: "src/large.ts", content: "é".repeat(65537) })).error);
  await writeFile(join(root, "src", "binary.txt"), "a\0b");
  assert.ok((await execute("read_file", { path: "src/binary.txt" })).error);
  assert.ok((await execute("write_file", { path: "src/binary.ts", content: "a\0b" })).error);
  for (const maxFiles of [0, 201, 2.5, "5"]) assert.ok((await execute("list_files", { maxFiles })).error);
  const result = await execute("list_files", { path: "src", maxFiles: 1 });
  assert.deepEqual(result, { files: ["src/binary.txt"], truncated: true });
}));

test("links cannot escape workspace or expose blocked content", async (t) => fixture(async ({ execute }, root) => {
  const outside = await mkdtemp(join(tmpdir(), "daypath-agent-outside-"));
  try {
    await writeFile(join(outside, "outside.txt"), "outside");
    try { await symlink(outside, join(root, "src", "linked"), process.platform === "win32" ? "junction" : "dir"); }
    catch (error) { if (["EPERM", "EACCES"].includes(error.code)) { t.skip("Link creation requires permissions on this host"); return; } throw error; }
    assert.ok((await execute("read_file", { path: "src/linked/outside.txt" })).error);
    assert.ok((await execute("write_file", { path: "src/linked/new.ts", content: "bad" })).error);
    assert.ok((await execute("write_file", { path: "src/linked/nested/new.ts", content: "bad" })).error);
    assert.ok((await execute("list_files", { path: "src/linked" })).error);
    assert.deepEqual((await execute("list_files", {})).files, ["src/hello.ts"]);
    assert.equal(await readFile(join(outside, "outside.txt"), "utf8"), "outside");
  } finally { await rm(outside, { recursive: true, force: true }); }
}));
