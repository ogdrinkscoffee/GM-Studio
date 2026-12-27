# `Grandmaster Studio`

> `Offline-first chess playing, engine analysis, post-game review, tactics training, and variant studio.` — built with strict project isolation, atomic persistence, fail-closed security boundaries, and zero-CLS layout stability.

<!-- Replace badge URLs once repository hosting and CI workflows are live. -->
![CI Status](https://img.shields.io/badge/ci-[CI_BADGE_STATUS]-lightgrey)
![Security Scan](https://img.shields.io/badge/security-[SEC_BADGE_STATUS]-lightgrey)
![Coverage](https://img.shields.io/badge/coverage-[COVERAGE_BADGE_STATUS]-lightgrey)
![Release](https://img.shields.io/badge/release-0.1.0-blue)
![License](https://img.shields.io/badge/license-MIT (workspace code) + GPL-3.0/AGPL-3.0 external engines/DLC-green)
![Platforms](https://img.shields.io/badge/platforms-[PLATFORM_BADGE]-informational)

> **Canonical 5-File Suite:** Operating rules → `AGENTS.md` · Setup, scripts, support, notices & changelog → `README.md` *(this file)* · Product, architecture, UI, API, DB, Firestore & AI spec → `docs/SPEC.md` · Security disclosure, threat model, privacy & license intake → `docs/SECURITY_AND_COMPLIANCE.md` · Contributing, templates, CoC, testing, deployment, handoff, glossary, ADR & prompt playbook → `docs/WORKFLOW_AND_TESTING.md`.

---

## Source Coverage Ledger (31 Source Files → 5 Canonical Files)

Every source Markdown file from `MD Files/` is merged into exactly one canonical owner (with no dropped rules, tables, or templates):

| Canonical Owner File | Merged Source Files from `MD Files/` | Count |
| :--- | :--- | :---: |
| **`AGENTS.md`** | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `docs/AGENTS_REFERENCE.md` *(+ Appendix A from `MASTER_TRANSFER_PROMPT.md`)* | **5** |
| **`README.md`** | `README.md`, `SUPPORT.md`, `THIRD_PARTY_NOTICES.md` *(attribution tables & `NOTICE` blocks)*, `CHANGELOG.md` | **4** |
| **`docs/SPEC.md`** | `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, `docs/BACKEND.md`, `docs/DATABASE.md`, `FIRESTORE.md`, `docs/PROMPTS.md` *(+ Fluent 2/motion note from `MASTER_TRANSFER_PROMPT.md`)* | **7** |
| **`docs/SECURITY_AND_COMPLIANCE.md`** | `SECURITY.md` *(root external disclosure)*, `docs/SECURITY.md` *(internal STRIDE)*, `docs/PRIVACY.md` *(+ Runtime Permissions Appendix)*, `MASTER_TRANSFER_PROMPT.md` *(Dec 2026 security floors)* *(+ license intake policy from `THIRD_PARTY_NOTICES.md`)* | **4** |
| **`docs/WORKFLOW_AND_TESTING.md`** | `CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/bug_report.md`, `.github/ISSUE_TEMPLATE/feature_request.md`, `CODE_OF_CONDUCT.md`, `docs/TESTING.md`, `docs/DEPLOYMENT.md` *(+ Windows/Android build addendum)*, `docs/HANDOFF.md`, `docs/GLOSSARY.md`, `docs/adr/0000-template.md`, `docs/prompt-playbook.md` | **11** |
| **Total** | **31 / 31 source files consolidated; zero dropped** | **31** |

---

## 1. Overview & Key Capabilities

`Grandmaster Studio` enables `Chess players, club improvers, and analysts` to `Play games vs engines/bots, review moves with Stockfish 19 & Gemini Coach, drill SM-2 blunder cards, explore openings/puzzles, and build custom variants.` across `Web (PWA), Windows Desktop (Tauri v2 x64), Android (arm64-v8a)`.

| Status | Platforms | Offline Support | License |
| :--- | :--- | :--- | :--- |
| `[RELEASE_STATUS]` | `Web (PWA), Windows Desktop (Tauri v2 x64), Android (arm64-v8a)` | `Full local play, Starter puzzle bank, Stockfish Lite WASM, local storage & IndexedDB (opt-in DLC for full books/puzzles/Syzygy/Maia-3)` | `MIT (workspace code) + GPL-3.0/AGPL-3.0 external engines/DLC` |

- **Durable by Default:** Atomic file writes (`temp -> fsync -> rename`), transactional migrations with automatic pre-migration backups, and safe quarantine for corrupt artifacts.
- **Workspace Isolation:** Every cache key, storage partition, query, and IPC envelope is scoped to an explicit `workspaceId` / `tenantId`.
- **Fail-Closed Security:** Strict allowlist validation, hostile-archive defenses (zip-slip, zip-bomb, header consistency, symlink refusal), centralized log redaction, and capability-scoped plugin sandboxing.
- **Offline & Degraded Resilience:** Core local workflows continue offline with bounded retry queues and explicit conflict resolution (`CONFLICT` state — no silent overwrites).
- **Predictable Performance & UI:** Enforced bundle/memory/latency budgets (`docs/SPEC.md` §1.6), deterministic disposal, and a `CLS = 0.00` target (`docs/SPEC.md` §2.9 & §3).
- **Honest Verification:** Unexecuted builds, scans, signatures, or OS checks are explicitly reported as `Unverified` alongside the exact verification command.

---

## 2. Architecture Snapshot

```text
+-------------------------------------------------------------------+
| L4 Presentation / UI Shell  (Zero-CLS skeleton, a11y, IPC proxy)  |
+------------------------------+------------------------------------+
                               | Typed IPC / RPC Envelope (TB-02)
                               v
+-------------------------------------------------------------------+
| L2 Application / Use-Cases  (Orchestration, idempotency, outbox)  |
+------------------------------+------------------------------------+
                               | Pure domain invariants
                               v
+-------------------------------------------------------------------+
| L0–L1 Domain Core & Kernel  (Types, AppError, port interfaces)    |
+------------------------------+------------------------------------+
                               | Dependency inversion
                               v
+-------------------------------------------------------------------+
| L3 Infrastructure Adapters  (Atomic FS, DB, LRU cache, Archive,   |
|                              HTTP/TLS, Keychain, Redacted Logs)   |
+------------------------------+------------------------------------+
         |                              |                     |
         v                              v                     v
  [Local FS / Keychain]        [Database / API]      [Plugin Sandbox]
```

Full topology, state machines, IPC envelope contracts, concurrency lanes, and storage specs live in `docs/SPEC.md` §2.

---

## 3. Prerequisites & Supported Matrix

### 3.1 Runtime & Toolchain Requirements

| Dependency | Required Version | Verification Command | Notes |
| :--- | :--- | :--- | :--- |
| `TypeScript / Rust / Kotlin` runtime | `Node.js >= 22.x (verified v22.24.0)` | `[RUNTIME_CHECK_CMD]` | Pinned via `[VERSION_PIN_FILE]` (e.g., `.nvmrc`, `rust-toolchain.toml`, `.python-version`) |
| `npm 10.x (verified 10.9.9)` | `10.9.9` | `[PKG_MGR_CHECK_CMD]` | Must match lockfile `package-lock.json` |
| Git | `>= 2.40` | `git --version` | Required for hooks & signed commits |
| `[NATIVE_TOOLCHAIN]` *(if applicable)* | `[NATIVE_TOOLCHAIN_VERSION]` | `[NATIVE_CHECK_CMD]` | Needed only when building `crates/ & apps/desktop/src-tauri/ & apps/android/` |
| `[CONTAINER_ENGINE]` *(optional)* | `[CONTAINER_VERSION]` | `[CONTAINER_CHECK_CMD]` | Optional for local integration DB/service dependencies |
| `[BROWSER_ENGINE]` *(for E2E)* | `[BROWSER_VERSION]` | `[E2E_CHECK_CMD]` | Required only to run `Unverified (Playwright not installed in sandbox)` |

### 3.2 Supported Target Platforms

| Platform / Target | Minimum Floor | Status | Verification Policy |
| :--- | :--- | :---: | :--- |
| `Linux (dev/CI)` (`x64` / `arm64`) | `[MIN_LINUX_FLOOR]` | `Active` | Primary CI runner |
| `macOS (Unverified)` (`arm64` / `x64`) | `[MIN_MACOS_FLOOR]` | `Active` | Check CI / release ledger |
| `Windows x64 (Tauri v2 NSIS)` (`x64` / `arm64`) | `[MIN_WINDOWS_FLOOR]` | `Active` | Check CI / release ledger |
| `Chromium / Chrome / Edge` | `[MIN_CHROMIUM_FLOOR]` | `Active` | Automated E2E + CLS |
| `Safari / WebKit` / `Firefox ESR` | `[MIN_ALT_BROWSER_FLOOR]` | `Active` | Nightly / release matrix |

> **Compatibility Honesty Note:** Targets not executed on the latest release commit are marked `Unverified` in release notes and `docs/WORKFLOW_AND_TESTING.md` §4.7.

---

## 4. Quick Start & Setup

```sh
# 1. Clone the repository
git clone https://github.com/ogdrinkscoffee/GM-Studio
cd grandmaster-studio

# 2. Verify pinned toolchain versions
[RUNTIME_CHECK_CMD]
[PKG_MGR_CHECK_CMD]

# 3. Install dependencies strictly from committed lockfile
npm ci

# 4. Copy local environment template (never commit real secrets)
cp .env.example .env

# 5. Optional: start ephemeral local backing services & apply dev migrations
[LOCAL_SERVICES_UP_CMD]
N/A (Cloud Firestore + schemaVersion local atomic migrations)

# 6. Launch development build / watch mode
npm run dev

# 7. Verify environment health
Unverified (Prettier not configured) && npm run lint && npm run typecheck && npm test
```

Store real secrets exclusively in `AI Studio Secrets / GitHub Actions Secrets` or your OS keychain — never inside source control.

### 4.1 Optional UI Component Registry: Aceternity UI (`@aceternity`) *(Web / React + Tailwind)*

> **Status:** `Unverified` — documentation blueprint only; no `components.json` or shadcn project is initialized in this documentation repository. Run these steps once a React/Tailwind app exists.

1. **Initialize `components.json` (if absent):**
   ```sh
   npx shadcn@latest init
   ```
2. **Register `@aceternity` inside `components.json`:**
   ```json
   {
     "registries": {
       "@aceternity": "https://ui.aceternity.com/registry/{name}.json"
     }
   }
   ```
3. **Install core peer dependencies & `cn()` helper** *(audit via `npm run audit` & `Unverified (license-checker not installed)` before commit)*:
   ```sh
   npm install motion clsx tailwind-merge lucide-react
   ```
   ```ts
   // lib/utils.ts
   import { ClassValue, clsx } from "clsx";
   import { twMerge } from "tailwind-merge";

   export function cn(...inputs: ClassValue[]) {
     return twMerge(clsx(inputs));
   }
   ```
   *(Some components import from `motion/react` and older examples use `framer-motion`; confirm per installed component.)*
4. **Install `bento-grid` (or browse/search the registry):**
   ```sh
   # Install via namespaced registry shortcut (or direct URL)
   npx shadcn@latest add @aceternity/bento-grid
   npx shadcn@latest add https://ui.aceternity.com/registry/bento-grid.json

   # Discover components
   npx shadcn@latest list @aceternity
   npx shadcn@latest search @aceternity -q "card"
   ```
5. **Render on home page & verify:** Wire `BentoGrid` / `BentoGridItem` into the home view with locked heights/aspect ratios (`CLS = 0.00`), `prefers-reduced-motion` + Low Battery Mode `0ms` degradation, and keyboard focus rings (`docs/SPEC.md` §3.10).

### 4.2 Optional UI Component Registry: React Bits (`@react-bits` / `jsrepo`) *(Web / React)*

> **Status:** `Unverified` — documentation blueprint only; no React project, `components.json`, `shadcn`, or `jsrepo` setup is initialized in this documentation repository. Run these steps once a React app exists. Every component installs as owned source code you can customize directly.

1. **Optional `components.json` registry alias (for `shadcn` CLI):**
   ```json
   {
     "registries": {
       "@react-bits": "https://reactbits.dev/r/{name}.json"
     }
   }
   ```
2. **Install via CLI (`shadcn` or `jsrepo` — both install the same source):**
   ```sh
   # shadcn CLI
   npx shadcn@latest add @react-bits/SplitText-JS-CSS

   # jsrepo CLI
   npx jsrepo@latest add https://reactbits.dev/r/SplitText-JS-CSS
   ```
   - **Variant ending (`<Component>-<JS|TS>-<CSS|TW>`):** Swap `SplitText` for any component, then choose `JS` or `TS` followed by `CSS` or `TW` (default to **`TS-TW`** in TypeScript + Tailwind projects).
   - **Package managers:** On `pnpm`, `yarn`, or `bun`, replace `npx` with `pnpm dlx`, `yarn`, or `bun x --bun`.
3. **Or install by hand (Code tab):**
   1. Open the component's **Code** tab on `reactbits.dev`.
   2. Pick **JavaScript** or **TypeScript** and **CSS** or **Tailwind** in the **Preferences** menu in the header (every Code tab follows).
   3. Copy the source files into your project (e.g., `SplitText.jsx` or `SplitText.tsx`).
   4. Install the dependencies listed on the Code tab (for example, `SplitText` uses GSAP — audit via `npm run audit` & `Unverified (license-checker not installed)` before commit):
      ```sh
      npm install gsap
      ```
      *(Other components may use `motion`/`framer-motion`, `ogl`, or `three` — install only what the chosen component requires.)*
4. **Import and use it:**
   ```jsx
   import SplitText from "./SplitText";

   <SplitText
     text="Hello, you!"
     delay={100}
     duration={0.6}
   />
   ```
5. **Verify before commit:** Lock container line-height/dimensions (`CLS = 0.00`), render final text immediately under `prefers-reduced-motion` and Low Battery Mode (`0ms`), revert GSAP contexts/`ScrollTrigger` and dispose `ogl`/`three` WebGL contexts on unmount, and never place `backdrop-filter: blur(...)` over live canvas/WebGL backgrounds (`docs/SPEC.md` §3.11).

---

## 5. Build & Packaging Matrix

| Target | Command | Output Artifact | Expected Budget | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Local dev server / app | `npm run dev` | In-memory / watch | N/A | Dev-only diagnostics enabled; still zero fake auth bypasses |
| Production build | `npm run build` | `apps/web/dist` | `Measure baseline first (target <= 500 KB initial gzipped JS+CSS)` KB web / `Android APK 180-280 MiB; Windows NSIS 220-340 MiB` MB bin | Fails on type errors & size budget breaches |
| `Linux (dev/CI)` package | `[PACKAGE_LINUX_CMD]` | `[LINUX_ARTIFACT]` | `220-340 MiB (Windows NSIS Base)` MB | Verify SHA-256 + signature (`Unverified (requires protected release signing keys)`) |
| `macOS (Unverified)` package | `[PACKAGE_MACOS_CMD]` | `[MACOS_ARTIFACT]` | `220-340 MiB (Windows NSIS Base)` MB | Requires Apple signing/notarization keys in CI |
| `Windows x64 (Tauri v2 NSIS)` package | `[PACKAGE_WINDOWS_CMD]` | `[WINDOWS_ARTIFACT]` | `220-340 MiB (Windows NSIS Base)` MB | Requires Authenticode signing cert in CI |
| Container image *(if applicable)* | `N/A (Express + Vite Node.js deployment)` | `[IMAGE_TAG]` | `[IMAGE_BUDGET_MB]` MB | Non-root user, read-only rootfs, minimal base |
| SBOM generation | `Unverified (syft/cyclonedx not installed)` | `[SBOM_ARTIFACT]` | N/A | Required for every release artifact |

Release signing, notarization, staged rollout, and rollback procedures live in `docs/WORKFLOW_AND_TESTING.md` §5.

---

## 6. Environment Variables Reference

All runtime environment variables are parsed and strictly validated at startup (`BOOTING` phase); missing required variables or malformed values **fail closed** before accepting requests.

| Variable | Required? | Secret? | Default | Validation / Allowed Values | Purpose |
| :--- | :---: | :---: | :--- | :--- | :--- |
| `NODE_ENV` | Yes | No | `production` | `development` \| `test` \| `staging` \| `production` | Selects runtime mode (never bypasses authZ) |
| `[LOG_LEVEL_VAR]` | No | No | `info` | `debug` \| `info` \| `warn` \| `error` | Structured log severity threshold |
| `PORT` | Conditional | No | `3000` | Integer `1024..65535` | HTTP/RPC listen port (server mode) |
| `[DATA_DIR_VAR]` | Conditional | No | OS app-data dir | Canonical writable absolute path | Root for isolated workspace storage |
| `firebase-applet-config.json (projectId + firestoreDatabaseId)` | Conditional | **Yes** | None | Valid TLS connection URI *(Firestore overlay: `gen-lang-client-0775128118` + `ai-studio-gmstudio-dc6c8883-8987-413e-8c77-7835ea8f8e65` — see `docs/SPEC.md` §6)* | Primary store (`docs/SPEC.md` §5–6) |
| `[API_BASE_URL_VAR]` | Conditional | No | None | `https://` origin (no trailing slash) | Remote backend endpoint (`docs/SPEC.md` §4) |
| `[AUTH_ISSUER_VAR]` | Conditional | No | None | `https://` OIDC issuer URL | Identity provider discovery URL |
| `[AUTH_SECRET_VAR]` | Conditional | **Yes** | None | `>= 256-bit` CSPRNG secret | Session/token signing key (`AI Studio Secrets / GitHub Actions Secrets`) |
| `[OTEL_ENDPOINT_VAR]` | No | No | Disabled | Allowlisted `https://` collector URL | Optional trace/metric export (`docs/SECURITY_AND_COMPLIANCE.md` §C) |
| `[REQ_TIMEOUT_MS_VAR]` | No | No | `20000` | Integer `500..60000` | Default outbound request timeout |
| `[MAX_IMPORT_BYTES_VAR]` | No | No | `10485760` | Positive integer `<= [HARD_CAP]` | Upload/archive compressed size cap |
| `[TELEMETRY_OPT_IN_VAR]` | No | No | `false` | `true` \| `false` | Explicit non-PII aggregate telemetry flag |

> **Security Rule:** Client-exposed prefixes (e.g., `VITE_*`, `NEXT_PUBLIC_*`, `PUBLIC_*`) are bundled publicly into user browsers/binaries. **Never** assign secrets or internal admin endpoints to public-prefixed variables.

---

## 7. Scripts Reference

| Script / Command | Category | Side Effects | When to Run |
| :--- | :--- | :--- | :--- |
| `npm install` | Setup | Mutates `node_modules` + `package-lock.json` | Only when intentionally changing deps |
| `npm ci` | Setup | Mutates `node_modules` only | Fresh checkout & CI |
| `npm run dev` | Dev | Local watch process | Active local development |
| `npm run build` | Build | Writes `apps/web/dist` | Before PR / release |
| `Unverified (Prettier not configured)` | Quality | Read-only | Every edit |
| `Unverified (Prettier not configured)` | Quality | Rewrites formatted files | Local cleanup |
| `npm run lint` | Quality | Read-only | Every edit |
| `npm run typecheck` | Quality | Read-only | Every code/contract edit |
| `Unverified (dependency-cruiser not configured)` | Quality | Read-only | Verifies `L0`–`L4` boundaries |
| `npm test` | Test | Ephemeral temp dirs | Every code edit |
| `Unverified (no separate contract suite configured)` | Test | Read-only / temp | IPC, schema, API, plugin edits |
| `npm test` | Test | Ephemeral DB/FS/loopback | Adapter, DB, FS, parser edits |
| `Unverified (Playwright not installed in sandbox)` | Test | Ephemeral runtime + browser | UI, auth, offline, release checks |
| `npm test` | Test | Ephemeral | Pre-PR full verification |
| `Unverified (dedicated fuzz harness not configured)` | Security | Bounded CPU + temp | Parser, archive, sanitizer edits |
| `Unverified (SAST scanner not configured)` | Security | Read-only | Auth, input, IPC, CI, dep edits |
| `Unverified (gitleaks not installed)` | Security | Read-only | Pre-commit / CI |
| `npm run audit` | Security | Reads advisory DB | Manifest/lockfile changes |
| `Unverified (license-checker not installed)` | Compliance | Read-only | New dependency or plugin |
| `Unverified (syft/cyclonedx not installed)` | Release | Writes `[SBOM_ARTIFACT]` | Release builds |
| `Unverified (requires protected release signing keys)` | Release | Signs `apps/web/dist` artifacts | Release build signing in CI |
| `Unverified (requires protected release signing keys)` | Release | Read-only | Verify signed release artifacts |
| `[CLEAN_CMD]` | Maintenance | Removes `apps/web/dist` / caches | Resolve stale build artifacts |

---

## 8. Repository Structure & Troubleshooting

```text
//
├── AGENTS.md                        # AI & human engineering contract (RULE-01..14)
├── README.md                        # This file — setup, scripts, support, notices, changelog
├── LICENSE                          # MIT (workspace code) + GPL-3.0/AGPL-3.0 external engines/DLC license text (external/unbundled)
├── .github/workflows/               # SHA-pinned, least-privilege CI pipelines (unbundled)
├── docs/
│   ├── SPEC.md                      # PRD, architecture, design, API, DB, Firestore & AI prompts
│   ├── SECURITY_AND_COMPLIANCE.md   # Public disclosure, STRIDE threat model, privacy & license intake
│   ├── WORKFLOW_AND_TESTING.md      # Contributing, templates, CoC, tests, deploy, handoff, glossary, ADR, playbook
│   └── adr/                         # Accepted per-decision ADRs (unbundled)
├── apps/web/src/                       # core/ | app/ | adapters/ | ui/ | entry/
├── crates/ & apps/desktop/src-tauri/ & apps/android//          # Sandboxed optional native/WASM/DLC boundary
├── tests/                     # unit/ | integration/ | contract/ | e2e/ | fuzz/ | fixtures/
└── scripts/                   # Build, verification, release utilities
```

| Symptom | Likely Cause | Diagnostic Check | Resolution |
| :--- | :--- | :--- | :--- |
| Install fails with lockfile mismatch | Wrong `npm 10.x (verified 10.9.9)` version or edited manifest without lockfile | `[PKG_MGR_CHECK_CMD]` + `git diff package-lock.json` | Switch to pinned version; never bypass lockfile integrity in CI |
| App boots straight into `SAFE_ERROR` | Missing/invalid env var, unreadable data dir, or on-disk `schemaVersion` newer than binary | Inspect redacted error `code` + `traceId` in startup log | Fix env var or upgrade binary; **never** manually edit version numbers to force downgrade |
| `STORAGE_LOCKED` on save (Windows) | Antivirus/indexer or second instance holds target file | Check running processes & lockfile owner | Close duplicate instance; retry after bounded backoff; exclude workspace cache dir only if approved |
| `ARCHIVE_ZIP_SLIP` / `RESOURCE_CAP_HIT` on import | Import bundle violates containment, header consistency, symlink, or ratio cap | Inspect import audit code (`docs/SECURITY_AND_COMPLIANCE.md` §B.6) | Re-export valid archive from trusted source; do **not** disable validation |
| `DEV_CMD` port already in use | Orphaned dev process holding `3000` | `lsof -i :3000` / `netstat -ano` | Terminate stale process or set `PORT` in `.env` |
| E2E fails locally with browser missing | Headless browser binaries not downloaded | `[E2E_CHECK_CMD]` | Run `[E2E_INSTALL_CMD]` or mark E2E `Unverified` in PR ledger |
| `CLS` test fails on PR | Async image/font/banner changed slot height post-paint | Inspect layout-shift trace artifact from CI | Reserve explicit `width`/`height`/`aspect-ratio` matching skeleton (`docs/SPEC.md` §2.9) |
| Native build fails in `crates/ & apps/desktop/src-tauri/ & apps/android/` | Missing OS SDK / compiler toolchain | `[NATIVE_CHECK_CMD]` | Install `[NATIVE_TOOLCHAIN]` pinned version; verify permissions |

---

## 9. Support & Help Routing

| What You Need | Correct Channel | Do NOT Use |
| :--- | :--- | :--- |
| **Security vulnerability or exploit** | Private disclosure via `docs/SECURITY_AND_COMPLIANCE.md` §A (`https://github.com/ogdrinkscoffee/GM-Studio/security/advisories/new` or `ogpremium@outlook.com`) | Public issues, PRs, forums, or chat |
| **Privacy / GDPR / DSR export or deletion request** | `ogpremium@outlook.com` (`docs/SECURITY_AND_COMPLIANCE.md` §C.6) | Public issue tracker |
| **Code of Conduct report or escalation** | `ogpremium@outlook.com` *(fallback: `ogpremium@outlook.com` — `docs/WORKFLOW_AND_TESTING.md` §3)* | Public threads |
| **Reproducible software bug, crash, or CLS glitch** | Bug Report template (`docs/WORKFLOW_AND_TESTING.md` §2.2) at `https://github.com/ogdrinkscoffee/GM-Studio/issues/new/choose` | Chat DMs (untracked) |
| **Feature proposal or API/IPC enhancement** | Feature Request template (`docs/WORKFLOW_AND_TESTING.md` §2.3) at `https://github.com/ogdrinkscoffee/GM-Studio/issues/new/choose` | Bug report template |
| **Usage help, setup question, or config troubleshooting** | `[SUPPORT_CHANNEL_URL]` *(e.g., GitHub Discussions)* | Bug report template |
| **Live outage / incident status** *(if hosted)* | `[STATUS_PAGE_URL]` | Filing duplicate issues |
| **Commercial / Enterprise support** *(if offered)* | `ogpremium@outlook.com` *(under `[SUPPORT_PLAN]`)* | Unmonitored social accounts |

- **Self-Service Resources:** Setup, env vars & troubleshooting (§3, §4, §6, §8) · Release notes & migration guides (§11) · Supported versions & EOS (`docs/SECURITY_AND_COMPLIANCE.md` §A.1) · Full documentation portal: `[DOCS_URL]`.
- **Question Checklist:** Include (1) version/SHA & install method, (2) OS/arch/runtime, (3) exact command/steps + error `code` & `traceId`, and (4) what you already tried. **Strip secrets, tokens, passwords, cookies, emails, customer content, and private paths (`<HOME>/...`) before posting publicly.**

### 9.1 Support Scope, Commercial Tiers & Escalation Etiquette

| Tier | Channel | Target First Response | Included Scope |
| :--- | :--- | :--- | :--- |
| Community (best effort) | `[SUPPORT_CHANNEL_URL]` | Best effort (no SLA) | Setup guidance, reproducible bugs on active/maintenance lines (`docs/SECURITY_AND_COMPLIANCE.md` §A.1) |
| `[SUPPORT_PLAN_PRO]` | `ogpremium@outlook.com` | `[PRO_SLA]` *(e.g., 1 business day)* | Config troubleshooting, upgrade guidance |
| `[SUPPORT_PLAN_ENT]` | `[ENT_PORTAL_OR_EMAIL]` | `[ENT_SLA]` *(e.g., 4h SEV-1)* | Dedicated triage, migration planning, SLA terms |

- We cannot debug heavily customized private forks, third-party unsigned plugins outside `Grandmaster Studio`, or EOL OSes/browsers.
- Avoid `"+1"` or `"any update?"` bumps — use thumbs-up reactions. For confirmed `SEV-0`/`SEV-1` data-loss outages on supported deployments, tag clearly (never post secrets or exploit steps publicly) or contact `ogpremium@outlook.com` / `ogpremium@outlook.com`. All spaces follow `docs/WORKFLOW_AND_TESTING.md` §3 (CoC).

---

## 10. License, Third-Party Notices & Attribution Ledger

Distributed under **`MIT (workspace code) + GPL-3.0/AGPL-3.0 external engines/DLC`** *(see external/unbundled root `LICENSE` for full terms; never add an open-source `LICENSE` to proprietary/all-rights-reserved projects such as FileSnacker)*. SPDX compatibility tiers and dependency intake rules live in **`docs/SECURITY_AND_COMPLIANCE.md` §D**.

| Field | Value |
| :--- | :--- |
| `Grandmaster Studio` License / Model | `MIT (workspace code) + GPL-3.0/AGPL-3.0 external engines/DLC` / `MIT source + GPL-3.0/AGPL-3.0 isolated engines & opt-in DLC` |
| Automated License Check / SBOM | `Unverified (license-checker not installed)` / `[SBOM_ARTIFACT]` generated by `Unverified (syft/cyclonedx not installed)` |
| Compliance Owner / Last Audit | `ogdrinkscoffee (legal review Pending/Unverified)` · `ogdrinkscoffee (ogpremium@outlook.com)` / `2026-12-27` (`Unverified` until run on release SHA) |

### 10.1 Attribution Inventory Tables *(Populate Automatically From `package-lock.json` & `[SBOM_ARTIFACT]`)*

| Component / Package | Pinned Version | Elected SPDX | Scope | Upstream Repository | Copyright / Notice Summary | Verified By / Date |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `Stockfish 19` | `sf_19` / Lite WASM | `GPL-3.0` | Bundled engine (`public/stockfish/`, native sidecar/`libstockfish19.so`) | `https://github.com/official-stockfish/Stockfish` | Copy in `apps/web/public/stockfish/COPYING.txt`; source offer in `THIRD_PARTY_LICENSES.md` | Repo notice checked `2026-12-27` |
| `Fairy-Stockfish` | Bundled WASM | `GPL-3.0` | Variant engine (`public/fairy-stockfish/`, `fairy-stockfish-mv/`) | `https://github.com/fairy-stockfish/Fairy-Stockfish` | `Copying.txt` & `AUTHORS` bundled | Repo notice checked `2026-12-27` |
| `Maia-3 79M ONNX` | `1.0.0` (DLC) | `AGPL-3.0` | Opt-in DLC pack (`maia3-79m.onnx`, ~311.72 MB, not in Base) | `https://github.com/CSSLab/maia-chess` | Isolated opt-in DLC; AGPL-3.0 network/source notice | Legal review `Unverified` |
| `Lichess Puzzle DB` | `1.0.0` | `CC0-1.0` | Starter bank + optional `puzzles_full` DLC | `https://database.lichess.org/#puzzles` | Public Domain Dedication | Repo notice checked `2026-12-27` |
| `Polyglot book.bin` | `1.0.0` | `ODbL-1.0` | Opening book (Base native / optional Web DLC) | `https://github.com/ChrisWhittington/polyglot-books` | Verify corpus attribution before commercial redistribution | Legal review `Unverified` |
| `chess.js` | `^1.4.0` | `BSD-2-Clause` | Runtime (`apps/web`) | `https://github.com/jhlywa/chess.js` | Preserve BSD-2-Clause copyright | `Unverified` (license scanner absent) |
| `@fontsource-variable/outfit`, `plus-jakarta-sans`, `jetbrains-mono` | `^5.3.1` | `OFL-1.1` | Runtime bundled webfonts | Fontsource / Google Fonts | Preserve OFL copyright; no Reserved Font Name reuse | Repo notice checked `2026-12-27` |
| `gsap` / `motion` / `lucide-react` | `^3.15.1` / `^12.23.24` / `^0.546.0` | Verify pinned `LICENSE` | Runtime (`apps/web`) | Official npm packages | Confirm `gsap` commercial/redistribution license terms | Legal review `Unverified` |
| `Aceternity UI` / `React Bits` | Not installed (optional blueprint) | Verify per-component if added | Optional future UI source | `https://ui.aceternity.com` / `https://reactbits.dev` | Audit fetched JSON/TSX before adopting | N/A (not installed) |

*(Dev/test-only dependencies must be excluded from production runtime artifacts — confirm via `npm run build` + bundle inspector.)*

### 10.2 Required Verbatim License Texts & `NOTICE` Reproductions
- **MIT / ISC / BSD Attributions:**
```text
[Insert verbatim copyright lines and full MIT / ISC / BSD-2-Clause / BSD-3-Clause
license text for every bundled runtime package and asset.]
```
- **Apache-2.0 `NOTICE` Entries:**
```text
[Insert verbatim contents of every upstream NOTICE file from Apache-2.0
runtime dependencies. Do not summarize or strip attribution lines.]
```
- **Conditional / Tier-B Disclosures (`MPL-2.0`, `LGPL`, `OFL-1.1`, `CC-BY-4.0`):**
```text
[List exact modified MPL-2.0 files (with source URL), LGPL dynamic-linking
re-linkability details, OFL-1.1 full license text, and CC-BY-4.0 credit lines.]
```

---

## 11. Changelog (`Keep a Changelog 1.1.0` & `SemVer 2.0.0`)

- **Semantic Versioning (`MAJOR.MINOR.PATCH[-prerelease][+build]`):** **`MAJOR` (`X.0.0`)** incompatible public API, CLI, IPC, config, `hostApiVersion`, or platform floor changes (Migration Guide required) · **`MINOR` (`0.X.0`)** backward-compatible features/additive fields/deprecations · **`PATCH` (`0.0.X`)** backward-compatible fixes, perf/CLS improvements, and security patches · **Pre-releases** (`-alpha.N`, `-beta.N`, `-rc.N`).
- **Standard Change Categories (exact order):** (1) `Added` · (2) `Changed` (mark `BREAKING:`) · (3) `Deprecated` (name replacement + target removal version) · (4) `Removed` · (5) `Fixed` (issue/PR ID) · (6) `Security` (`GHSA`/`CVE`, severity, upgrade urgency) · (7) `Verification Notes` (executed vs. `Unverified` checks/platforms per `AGENTS.md` §10).
- **Entry Writing Standards:** Write for users and operators (impact, scope, action needed); never disclose unpatched exploit details (`docs/SECURITY_AND_COMPLIANCE.md` §A); every `BREAKING:` entry includes a `Before -> After` snippet and rollback note; include ISO 8601 date (`YYYY-MM-DD`) and comparison links (`[X.Y.Z]: https://github.com/ogdrinkscoffee/GM-Studio/compare/v[PREV_VERSION]...vX.Y.Z`).

### [Unreleased]
- **Added:** Consolidated repository documentation into 5 canonical Markdown files (`AGENTS.md`, `README.md`, `docs/SPEC.md`, `docs/SECURITY_AND_COMPLIANCE.md`, `docs/WORKFLOW_AND_TESTING.md`).
- **Added:** Documented optional **Aceternity UI (`@aceternity`)** shadcn registry setup, component catalog, motion/zero-CLS governance, supply-chain hardening, and copy-paste integration prompt across all 5 canonical docs (not yet installed in a runtime project).
- **Added:** Documented optional **React Bits (`@react-bits` / `jsrepo`)** CLI & manual installation (`JS|TS` × `CSS|TW` variants, `SplitText`/`gsap` example), component catalog, GSAP/WebGL/reduced-motion governance, supply-chain hardening, and copy-paste integration prompt across all 5 canonical docs (not yet installed in a runtime project).
- **Changed / Deprecated / Removed / Fixed / Security:** *(None yet.)*
- **Verification Notes:** Core release pipeline, artifact signing, and cross-platform matrix: `Unverified` until `[RELEASE_TAG]` CI executes.

<!--
RELEASE ENTRY TEMPLATES (Copy above when cutting a real release; remove placeholders & delete comment once used.)

## [1.1.0] - YYYY-MM-DD
### Added
- **Offline Outbox Conflict UI (`FR-013`):** Side-by-side resolution controls when a queued offline edit collides with a newer remote revision (`#214`).
- **Workspace Archive Export Manifest (`FR-009`):** Export bundles include a SHA-256 checksum manifest (`#229`).
### Changed
- **Archive Import Limits (`NFR-R06`):** Reduced default max compression ratio from `200:1` to `100:1` (`#241`; overridable up to hard ceiling via `[MAX_IMPORT_BYTES_VAR]`).
### Deprecated
- **Config key `legacyCachePath`:** Deprecated in favor of `[DATA_DIR_VAR]`, scheduled for removal in `2.0.0` (single warning per session, `#250`).
### Fixed
- **Atomic Rename Lock Handling (`FR-005`):** Bounded retry (`3` attempts, jittered backoff) on transient Windows AV/indexer locks (`#258`).
- **Zero-CLS Error Surface (`NFR-P05`):** Locked height on inline error slot (`#262`).
### Security
- **`[GHSA-xxxx-xxxx-xxxx]` / `[CVE-YYYY-NNNNN]` — Critical (CVSS `9.1`) — Zip-Slip Path Normalization Bypass:** Affected `>= 1.0.0, < 1.0.3`; patched in `1.1.0` / `1.0.3`; credit `[RESEARCHER_OR_ANONYMOUS]`.
- Raised minimum dependency floor for `[DEPENDENCY_NAME]` to `>= [PATCHED_VERSION]` for `[CVE-YYYY-MMMMM]` (`High`, CVSS `7.5`).
### Verification Notes
- Linux `x64` CI: `Verified (Pass)` on `[SHORT_SHA]`; macOS `arm64` notarization (`Unverified (requires protected release signing keys)`): `Unverified` — run `[MACOS_RELEASE_JOB]`.

## [2.0.0] - YYYY-MM-DD
### Changed
- **`BREAKING:` Removed `legacyCachePath` configuration key** (fails closed with `CONFIG_INVALID`).
- **`BREAKING:` IPC Envelope `schemaVersion` bumped from `1` to `2`** (requires explicit `workspaceId`, rejects unknown fields).
### Migration Guide (`1.x` -> `2.0.0`)
1. Back up workspace data via `1.x` export (`FR-009`).
2. Update env config — Before (`1.x`): `legacyCachePath=/var/lib/app/cache` | After (`2.0.0`): `[DATA_DIR_VAR]=/var/lib/app/data`.
3. Update IPC/plugin clients (`schemaVersion: 2`, `workspaceId`, `minHostApi: "2.0.0"`).
4. Verify via `N/A (Cloud Firestore + schemaVersion local atomic migrations)` and confirm `<store>.bak-v1` exists.
5. Rollback (`2.0.0` -> `1.x`): Restore `<store>.bak-v1` with `1.x` binary and revert `[DATA_DIR_VAR]` (`SAFE_ERROR` blocks lossy downgrade).
### Verification Notes
- Migration test from `1.0.0` and `1.4.2` golden fixtures: `Verified (Pass)` (`npm test`).
-->

### [0.1.0] - `2026-12-27` *(Template Initial Baseline — update upon first tag)*
- **Added:** Initial repository scaffold, placeholder configuration, and engineering baseline (`Grandmaster Studio`).
- **Verification Notes:** Release artifacts and cross-platform install tests: `Unverified` until initial release CI runs.

*(Comparison links — update on every tagged release: `[Unreleased]: https://github.com/ogdrinkscoffee/GM-Studio/compare/v0.1.0...HEAD` | `[0.1.0]: https://github.com/ogdrinkscoffee/GM-Studio/releases/tag/v0.1.0` | `[X.Y.Z]: https://github.com/ogdrinkscoffee/GM-Studio/compare/v[PREV_VERSION]...vX.Y.Z`.)*
