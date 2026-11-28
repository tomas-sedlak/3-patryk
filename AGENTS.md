## PERUN coding assistance

Use `npm run ai -- --input <prompt-file> --output .perun/result.txt` to delegate small coding tasks, test ideas, or code reviews to PERUN. The CLI reads `PERUN_API_KEY` from the ignored `.env.perun.local` file or the environment. Never put the key in source, prompts, Git, browser code, or command arguments.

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
