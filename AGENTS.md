## OpenCode / Perun

- Uses project-local `.perun/opencode/opencode.exe` (OpenCode 1.19.6; install ZIP archive sha256 `d4fc63f09bd14ee2308c05d34c231a8d09c3e945fd2e86ef4ea1a41b31dd1830`); never global. See `docs/opencode-perun.md` for full details.
- Run: `npm run ai:opencode -- --input .perun/task.md`.
- Default model `gpt-oss-120b`; harder tasks `deepseek-v4.1-flash` or `glm-5.3-flash`.
- Small tasks, explicit file paths (glob/grep denied); `--read-only` for reviews.
- `PERUN_API_KEY` lives in git-ignored `.env.perun.local`, never inline.
- App-permission restrictions, not an OS sandbox; harness connects to PERUN.
- Limits: 12 steps / 180s; branch `simi` only.
- Fresh per-run state isolated in `.perun/opencode-runs/<run-id>` to isolate tasks; old `opencode-state` preserved, no auto-deletion. The earlier hang was caused by unclosed stdin, not stale state; launcher unit tests cover timeout, redaction, and closed stdin.
- `ai:agent` remains a custom filesystem-enforcing fallback. Live read/edit verified; fake secret denial verified; launcher unit tests cover timeout, redaction, and closed stdin.

## PERUN coding assistance

Use `npm run ai -- --input <prompt-file> --output .perun/result.txt` to delegate small coding tasks, test ideas, or code reviews to PERUN. The CLI reads `PERUN_API_KEY` from the ignored `.env.perun.local` file or the environment. Never put the key in source, prompts, Git, browser code, or command arguments.

For a coding subagent that reads and edits files, use `npm run ai:agent -- --input .perun/task.txt`. Give it explicit output paths and a bounded task. `--read-only` is suitable for reviews. The runner grants reads of project text and writes under `src/`, `tests/`, `public/`, and `data/`; it blocks secrets, databases, Git internals, generated/dependency folders, linked paths, all outside-project paths, and the D drive. It has no shell, package-install, network-tool, Git, or permission-changing capability. Model requests cannot expand these permissions. Default limits are six API turns, thirty file-tool calls, and 2048 response tokens per turn. Review the resulting diff and run checks yourself; the worker does not execute tests.

- Default to `gpt-oss-120b` for bounded, low-stakes coding tasks. Use `--model deepseek-v4.1-flash` for a harder implementation or review when needed.
- Include only the relevant code and requirements in a prompt; omit `.env` contents, credentials, attendee records, and personal data.
- Treat generated code as a draft. Review it, apply only the necessary changes, and run the checks appropriate to those changes. Never execute a model response as a shell command.
- Store temporary prompt/response files in the ignored `.perun/` directory. `npm run ai -- --help` lists options, and `npm run ai -- --models` checks available models.
- If network access needs approval, leave that request pending and continue independent work. Report the blocker; do not silently claim the API ran.
- Keep this task's changes on branch `simi`; do not merge into `main`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
