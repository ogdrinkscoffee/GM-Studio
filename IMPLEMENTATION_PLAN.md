# Grandmaster Studio — Implementation Plan (Phase 3 & Phase 4)

**Status:** Executing (all 50 Phase 2 defaults approved)  
**Scope:** Web (`apps/web`), Express Server (`server.ts`), Versioned AI Prompts (`prompts/`), Firebase Config & Rules Tests, CI Workflows (`.github/workflows/`), and 5-File Canonical Documentation Suite (`AGENTS.md`, `README.md`, `docs/SPEC.md`, `docs/SECURITY_AND_COMPLIANCE.md`, `docs/WORKFLOW_AND_TESTING.md`).  
**Date:** 2026-12-27

## Accepted Architecture & Placement Decisions
- **Doc Layout:** `AGENTS.md` and `README.md` at `/`; `SPEC.md`, `SECURITY_AND_COMPLIANCE.md`, and `WORKFLOW_AND_TESTING.md` moved to `docs/`.
- **Cleanup:** Deleted stray `/bun.lock` (npm standardized); created root `/LICENSE` (MIT with explicit third-party copyleft carve-out); updated `/THIRD_PARTY_LICENSES.md` removing broken `DECISIONS.md (Q03)` link.
- **Firebase Schema:** Preserve live owner-scoped schema (`/users/{userId}/cloud/studioState`, `/users/{userId}/games/{gameId}`, `/users/{userId}/srsCards/{cardId}`) on project `gen-lang-client-0775128118` / database `ai-studio-gmstudio-dc6c8883-8987-413e-8c77-7835ea8f8e65`.
- **Three-Project Firewall:** Zero cross-contamination with unrelated projects listed in `AGENTS.md` Appendix A.
- **Preserved Features:** All existing chess gameplay, analysis, review, DLC manager, and Maia-3 banner placements (`PlayGroupedSetupPanel`, `BotRosterModal`, `EngineMatch`) remain intact.

## Milestones

| # | Milestone | Files | Verification |
| :---: | :--- | :--- | :--- |
| 1 | **Docs Layout, Cleanup & Legal Files** | `docs/*.md`, `LICENSE`, `THIRD_PARTY_LICENSES.md`, remove `bun.lock` | `ls`, link checker |
| 2 | **Resolve Placeholders & Firebase Repo Config** | `AGENTS.md`, `README.md`, `docs/*.md`, `firebase.json`, `.firebaserc`, `firestore.indexes.json`, `tests/firestore.rules.test.ts` | Internal link check, `npm run lint:rules` |
| 3 | **Web Error Handling & Strict TS** | `apps/web/tsconfig.json`, `CoursesView.tsx`, `EngineMatch.tsx`, `CustomVariantStudio.tsx`, `utils/sound.ts` | `npm run typecheck`, `compile_applet`, `lint_applet` |
| 4 | **Server Hardening & Versioned AI Prompts** | `prompts/registry.json`, `prompts/coach/*.md`, `prompts/coach/*.schema.json`, `server/promptGuard.ts`, `server.ts`, `tests/promptAndEnvelope.test.ts` | `npm run lint:server`, `npm test` |
| 5 | **CI Workflows & Scripts** | `package.json`, `.github/workflows/ci.yml`, `.github/workflows/stage-dlc-packs.yml`, `.github/workflows/build-release-apk.yml` | Static review + `compile_applet` + `lint_applet` + `npm test` |
| 6 | **Final Verification & Honest Ledger** | Coverage Matrix + Honest Verification Ledger (`Unverified` for absent toolchains/console steps) | Live dev server curl + final report |

## Security & Durability Safeguards
- Server-side `GEMINI_API_KEY` stays strictly in `process.env`; untrusted user inputs in `/api/coach/analyze` and `/api/coach/explain-move` are delimited in `<untrusted_*>` tags with closing-tag neutralization, redacted for common secrets/PII, bounded by `AbortController` timeout, and validated against strict output field bounds.
- Every API response echoes `X-Trace-Id`; RFC 9457 error responses include `schemaVersion`, `traceId`, `category`, and `retryable` without leaking internal stack traces.
- `server.ts` handles `SIGTERM`/`SIGINT` graceful shutdown and aliases `/api/healthz`.
- Plain `http://` Syzygy fallback removed from `stage-dlc-packs.yml`; `build-release-apk.yml` fails closed on missing release signing secrets for `v*` tags.
- Zero `.catch(() => {})` silent swallows remain in the 4 audited web files.
