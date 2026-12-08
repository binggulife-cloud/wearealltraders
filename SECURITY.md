# Security & Trust Manifesto — We Are All Traders (`wearealltraders.org`)

> **"Don't trust us. Verify every byte in your browser."**
> **"우리를 믿지 마세요. 브라우저에서 모든 바이트를 직접 검증하세요."**

We Are All Traders is a **local-first, static, open-source** chart study studio.
We designed the architecture so that **even if we wanted to collect your trades, steal your keys, or push a silent malicious update, the platform structurally cannot.**

---

## 1. Six Non-Negotiable Security Guarantees (6대 불변 보안 원칙)

1. **Zero Server Login & Zero User Database (서버 로그인 0 · 중앙 DB 0)**
   - There is no user account system, no session cookie, and no backend database storing your notes, watchlists, drawings, or simulated trades.
   - All personal workspace data stays in your browser (`IndexedDB`) and portable local files (`.wat.json`).

2. **Zero Brokerage Order / Execution APIs (실주문 API 0)**
   - `wearealltraders.org` is strictly an educational and historical chart-replay tool.
   - It never asks for brokerage trading passwords, signing certificates, or order-execution API keys.

3. **Zero Silent Auto-Updates (무음 자동 업데이트 0)**
   - We do not distribute opaque `.exe` / `.dmg` installers that silently self-update in the background.
   - Every line of frontend code is served as plain static assets from open-source commits, auditable directly in browser DevTools.

4. **Strict `drive.file` Scope Only for Google Drive BYOS (`drive.file` 단독 스코프)**
   - Google Drive sync is 100% optional and **lazy-loaded** (zero requests to Google until you explicitly click **Connect**).
   - We request **only** `https://www.googleapis.com/auth/drive.file` (non-sensitive scope) with `include_granted_scopes: false`.
   - The app can read/write **only** the plain JSON files inside the `WeAreAllTraders/` folder it creates. If Google returns any broader scope, the app immediately revokes the token.

5. **User-Initiated `127.0.0.1` Pairing for Optional Local MCP (로컬 MCP 페어링 보안)**
   - The optional `wat-mcp` local companion (`scripts/wat_mcp_bridge.mjs`) communicates only over `ws://127.0.0.1:*` **after** you manually start the local process and type its printed port and one-use pairing code.
   - User-authored labels and notes are flagged with `untrusted: true` to defend against prompt injection.
   - All AI mutations go through the app's atomic Undo stack (`⌘Z`), and the bridge terminates immediately when the tab closes, reloads, or the companion exits.

6. **Sandboxed Custom Indicators & Strict CSP (지표 샌드박스 · 엄격한 CSP)**
   - Custom indicators execute inside an isolated sandbox frame/worker with a hard **1,500ms infinite-loop kill switch** (no DOM, cookie, or network access).
   - Every HTTP response enforces a strict `Content-Security-Policy` (`default-src 'none'`), `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.

---

## 2. 1-Second Self-Verification in Browser DevTools (1초 자가검증 가이드)

You do not need to take our word for it. Verify `wearealltraders.org` yourself in 10 seconds:

1. Open `https://wearealltraders.org/historicalcharts/` in an **Incognito / Private window**.
2. Press `F12` (or `⌘⌥I`) → open the **Network** tab → reload the page.
3. Confirm the following:
   - **External data exfiltration = 0**: Only `wearealltraders.org` assets load (plus optional cookieless `cloudflareinsights.com` beacon if enabled). **Zero** requests to `accounts.google.com`, ad networks, or third-party trackers while disconnected.
   - **Application → Cookies = 0**: Completely empty.
   - **Response Headers**: Click the main document and verify `Content-Security-Policy` matches our published `app/_headers`.
4. Add a chart note or upload a local CSV / private `.wat-pack.json` while watching the **Network** tab: **0 outbound network requests** are triggered.

---

## 3. Reporting a Vulnerability (취약점 제보)

If you discover a security issue (e.g., XSS in CSV/JSON/annotation rendering, CSP bypass, sandbox escape, or unintentional data leak):

- **Do not** open a public GitHub issue for unpatched security flaws.
- Report privately via **GitHub Security Advisories** (`Security` tab → `Report a vulnerability`) or `security@wearealltraders.org` once domain email routing is enabled.
- We aim to acknowledge reports within **48 hours** and publish a transparent fix + changelog once resolved.
