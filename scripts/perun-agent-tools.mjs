import { lstat, realpath, readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, relative, sep, dirname, extname } from "node:path";

const maxBytes = 128 * 1024;
const blockedDirectories = new Set([".git", ".aws", ".codex", ".agents", ".ssh", "node_modules", ".next", ".perun"]);
const writeRoots = new Set(["src", "tests", "public", "data"]);
const textExtensions = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".css", ".md", ".html", ".svg", ".sql", ".txt"]);
const readableExtensions = new Set([...textExtensions, ".prisma", ".yaml", ".yml", ".toml", ".xml", ".lock"]);

function readableName(name) {
  return readableExtensions.has(extname(name).toLowerCase()) ||
    [".gitignore", ".gitattributes", ".editorconfig", "license"].includes(name.toLowerCase());
}

function sensitiveName(name) {
  const lower = name.toLowerCase();
  return lower.startsWith(".env") || [".npmrc", ".netrc", ".git-credentials"].includes(lower) ||
    /\.(?:db|sqlite|sqlite3)(?:-(?:journal|wal|shm))?$/i.test(name) ||
    /^(?:auth|cookies?|storage[_-]?state|sessions?|session[_-]?storage)\.json$/i.test(name) ||
    /\.(?:pem|key|p12|pfx|jks|keystore|der|crt|cer)$/i.test(name) ||
    /^(?:id_rsa|id_dsa|id_ecdsa|id_ed25519)(?:\.|$)/i.test(name) ||
    /(?:^|[._-])(?:secrets?|credentials?|passwords?|tokens?|keys?|api[_-]?key)(?:[._-]|$)/i.test(name);
}

function pathParts(input, allowRoot = false) {
  if (typeof input !== "string" || !input || input.includes("\0") || input.includes(":")) throw new Error("Use a relative workspace path.");
  const normalized = input.replaceAll("\\", "/");
  if (allowRoot && normalized === ".") return [];
  if (normalized.startsWith("/")) throw new Error("Use a relative workspace path.");
  const parts = normalized.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." || /[.\s]$/.test(part) ||
    /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
    throw new Error("Invalid workspace path.");
  }
  if (parts.some((part) => blockedDirectories.has(part.toLowerCase()) || sensitiveName(part))) {
    throw new Error("That path is excluded from coding-agent access.");
  }
  return parts;
}

function inside(root, target) {
  const rel = relative(root, target);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !rel.includes(":"));
}

const tool = (name, description, properties, required = []) => ({
  type: "function",
  function: { name, description, parameters: { type: "object", properties, required, additionalProperties: false } },
});

export async function createWorkspaceTools(workspaceRoot) {
  if (typeof workspaceRoot !== "string" || /^d:/i.test(workspaceRoot)) throw new Error("Workspace must stay on an allowed drive.");
  const root = await realpath(workspaceRoot);
  if (!(await lstat(root)).isDirectory()) throw new Error("Workspace root must be a directory.");

  // Check every existing component, not just the final file. This rejects junctions
  // and symlinks before walking or creating directories underneath them.
  async function checkedPath(parts, allowMissing = false) {
    let current = root;
    let missing = false;
    for (const part of parts) {
      current = resolve(current, part);
      if (!inside(root, current)) throw new Error("Path must stay inside the workspace.");
      if (missing) continue;
      let stat;
      try { stat = await lstat(current); }
      catch (error) {
        if (allowMissing && error.code === "ENOENT") { missing = true; continue; }
        throw new Error("Workspace path was not found or cannot be accessed.");
      }
      if (stat.isSymbolicLink()) throw new Error("Links and junctions are excluded from coding-agent access.");
      if (stat.isFile() && stat.nlink > 1) throw new Error("Files with multiple hard links are excluded from coding-agent access.");
      const canonical = await realpath(current);
      if (!inside(root, canonical)) throw new Error("Path must stay inside the workspace.");
      // Re-validate resolved names too, including Windows short-name aliases.
      const canonicalRelative = relative(root, canonical);
      if (canonicalRelative) pathParts(canonicalRelative);
    }
    return current;
  }

  const definitions = [
    tool("list_files", "List accessible workspace files recursively. Secret, dependency, generated, and linked paths are excluded.", {
      path: { type: "string", description: "Relative directory; defaults to ." },
      maxFiles: { type: "integer", minimum: 1, maximum: 200, description: "Maximum files returned; defaults to 100" },
    }),
    tool("read_file", "Read a workspace text file, at most 128 KiB. Secret files are excluded.", { path: { type: "string" } }, ["path"]),
    tool("write_file", "Write a text file under src/, tests/, public/, or data/ only, at most 128 KiB. Agent instructions and secrets cannot be changed.", {
      path: { type: "string" }, content: { type: "string" },
    }, ["path", "content"]),
  ];

  async function execute(name, args) {
    try {
      if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Tool arguments must be an object.");
      if (!["list_files", "read_file", "write_file"].includes(name)) throw new Error("Unknown workspace tool.");
      const parts = pathParts(args.path === undefined && name === "list_files" ? "." : args.path, name === "list_files");
      const path = parts.join("/") || ".";
      if (name === "list_files") {
        const limit = args.maxFiles ?? 100;
        if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error("maxFiles must be an integer between 1 and 200.");
        const directory = await checkedPath(parts);
        if (!(await lstat(directory)).isDirectory()) throw new Error("Choose a directory to list.");
        const files = [];
        async function walk(baseParts) {
          const dir = await checkedPath(baseParts);
          const entries = await readdir(dir, { withFileTypes: true });
          entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
          for (const entry of entries) {
            const next = [...baseParts, entry.name];
            try { pathParts(next.join("/")); } catch { continue; }
            if (entry.isSymbolicLink()) continue;
            if (entry.isDirectory()) {
              await walk(next);
            } else if (entry.isFile() && readableName(entry.name)) {
              await checkedPath(next);
              files.push(next.join("/"));
            }
            if (files.length > limit) return;
          }
        }
        await walk(parts);
        return { files: files.slice(0, limit), truncated: files.length > limit };
      }
      if (name === "read_file") {
        if (!readableName(parts.at(-1))) throw new Error("Only text source and documentation files can be read.");
        const target = await checkedPath(parts);
        const stat = await lstat(target);
        if (!stat.isFile()) throw new Error("Choose a regular file to read.");
        if (stat.size > maxBytes) throw new Error("File exceeds the 128 KiB limit.");
        const content = await readFile(target, "utf8");
        if (Buffer.byteLength(content, "utf8") > maxBytes) throw new Error("File exceeds the 128 KiB limit.");
        if (content.includes("\0")) throw new Error("Only text files can be read.");
        return { path, content };
      }
      if (!writeRoots.has(parts[0]) || parts.length < 2 || !textExtensions.has(extname(parts.at(-1)).toLowerCase()) ||
        parts.some((part) => part.toLowerCase() === "agents.md")) {
        throw new Error("Writes are limited to text source files under src/, tests/, public/, and data/; agent instructions cannot be changed.");
      }
      if (typeof args.content !== "string" || args.content.includes("\0")) throw new Error("content must be text.");
      const bytes = Buffer.byteLength(args.content, "utf8");
      if (bytes > maxBytes) throw new Error("Content exceeds the 128 KiB limit.");
      const target = await checkedPath(parts, true);
      await mkdir(dirname(target), { recursive: true });
      await checkedPath(parts.slice(0, -1));
      // Recheck existing targets after mkdir rather than trusting the earlier walk.
      await checkedPath(parts, true);
      await writeFile(target, args.content, "utf8");
      return { path, written: true, bytes };
    } catch (error) {
      // Filesystem exceptions can contain absolute paths; expose only our own messages.
      return { error: error.code ? "Workspace operation failed. Check that the path is an accessible regular file or directory." : error.message || "Workspace operation failed." };
    }
  }
  return { definitions, execute };
}
