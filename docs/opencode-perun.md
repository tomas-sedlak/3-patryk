# OpenCode / Perun integration

This document describes the pinned OpenCode 1.19.6 official Windows baseline binary used by the Perun harness. This is a project-local install only — never a global install.

## Binary

- Path: `.perun/opencode/opencode.exe` (project-relative only)
- Version: OpenCode 1.19.6 (official Windows x64 baseline)
- SHA-256 (ZIP archive): `d4fc63f09bd14ee2308c05d34c231a8d09c3e945fd2e86ef4ea1a41b31dd1830`
- Download: https://github.com/anomalyco/opencode/releases/download/v1.19.6/opencode-windows-x64-baseline.zip

## Reproducible download and verification (PowerShell)

Run from the repository root only. No deletes; paths are project-relative. The SHA-256 below is the hash of the **ZIP archive**; verify it **before** `Expand-Archive`.

```powershell
$zip = ".perun/opencode/opencode-windows-x64-baseline.zip"
$url = "https://github.com/anomalyco/opencode/releases/download/v1.19.6/opencode-windows-x64-baseline.zip"
$expected = "d4fc63f09bd14ee2308c05d34c231a8d09c3e945fd2e86ef4ea1a41b31dd1830"

New-Item -ItemType Directory -Force -Path ".perun/opencode" | Out-Null
Invoke-WebRequest -Uri $url -OutFile $zip

$actual = (Get-FileHash -Algorithm SHA256 -Path $zip).Hash.ToLowerInvariant()
if ($actual -ne $expected) {
  throw "SHA256 mismatch (ZIP archive): expected $expected, got $actual"
}

Expand-Archive -Path $zip -DestinationPath ".perun/opencode" -Force
```

The extracted binary is `.perun/opencode/opencode.exe`.

## Secrets

- `.env.perun.local` is git-ignored and holds `PERUN_API_KEY`.
- The key is **never** passed inline on the command line and never committed.
- Fake secret denial verified: the harness rejects secret-file reads and never echoes key material.

## Orchestrator usage

```
npm run ai:opencode -- --input .perun/task.md
```

Guidelines:

- Keep tasks small and supply **explicit file paths**.
- Use `--read-only` for reviews.
- Select a model with `--model <name>`.
- Default model is `gpt-oss-120b`; use `deepseek-v4.1-flash` or `glm-5.3-flash` for harder tasks.
- The harness reads text and may edit only files within the `src/`, `tests/`, `public/`, and `data/` extension allowlist.
- Shell and network tools, Git commands, secret files and outside-project access are denied via OpenCode app permissions — **not** an OS sandbox.
- The harness itself connects to PERUN.
- `glob`/`grep` are denied, so always supply explicit file paths.
- Limits: 12 steps, 180 seconds.
- Allowed branch: `simi` only.

## State and debugging

- Debug state lives in `.perun/opencode-runs/<run-id>` and is isolated per run to isolate tasks.
- Previous `opencode-state` is preserved after a hang; there is **no automatic deletion**.
- The earlier hang was caused by unclosed stdin, not by stale state; the launcher unit tests now cover timeout, redaction, and closed stdin.

## Workflow

The orchestrator reviews the diff, runs tests, and commits.

## Fallback

The existing custom `ai:agent` remains a custom filesystem-enforcing fallback with direct filesystem checks.

## Status

Live read/edit verified; fake secret denial verified; launcher unit tests cover timeout, redaction, and closed stdin.
