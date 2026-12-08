# We Are All Traders

**We Are All Traders** (`wearealltraders.org`)는 [Lichess.org](https://lichess.org/about) 계보의 오픈 공공재다. 역사 차트를 브라우저에서 열고, 미래 봉을 가린 채 연습하고, 기록은 자기 브라우저와 자기 파일로 가져간다.

We Are All Traders (`wearealltraders.org`) is an open public commons in the Lichess.org line. Open a historical chart in the browser, practice with future bars hidden, and keep the record in your browser and your own files.

서버 로그인 0 · 실주문 API 0 · 무음 자동업데이트 0 · `objective = love`

Zero server login · zero live-order APIs · zero silent auto-updates · `objective = love`

첫 공개 경로는 [`/historicalcharts/`](https://wearealltraders.org/historicalcharts/)다. 이 릴리스의 시세는 합성 표본 **SYN-001, SYN-002, SYN-003**뿐이며 실제 종목·벤치마크 시세가 아니다. 우리를 믿지 말고 브라우저에서 바이트를 검증한다. 원칙은 [SECURITY.md](SECURITY.md)에 있다.

The first public path is [`/historicalcharts/`](https://wearealltraders.org/historicalcharts/). This release ships only the synthetic fixtures **SYN-001, SYN-002, and SYN-003** — no real instrument or benchmark quotes. Do not trust us. Verify the bytes in your browser. The guarantees are in [SECURITY.md](SECURITY.md).

## 한눈에 / At a glance

**Global English default (`EN / KO`).** Ships in English by default with a 1-click `EN / KO` toggle (shortcut `L`). Both English and Korean commands work identically in the `wat>` bar.

**Ultra-minimal header & 🔒 / 🔓 Lockable Layout.** `🔒 Locked` (default) hides module chrome for a calm full-bleed chart. Click `🔒` (or press `E`) to open `🔓 Unlocked` mode: drag any module handle (`⋮⋮`) to dock onto Top / Bottom / Left / Right dropzones, drag splitters, switch presets (`1`–`4` or toolbar), add/remove modules (`+ Add Module`), or open the full Workbench — then click `🔒 Lock` to fix your layout.

**Direct Canvas Manipulation (TradingView feel).**
- **Right Price Axis**: drag vertically to zoom/compress scale; double-click to Auto-fit.
- **Bottom Time Axis**: drag horizontally to zoom bar density; double-click to reset view.
- **Internal Panel Dividers (Price ↔ RS ↔ Volume ↔ Earnings)**: hover for amber highlight & `row-resize`, drag vertically to resize heights live (persisted to `scene.wat.json` with `⌘Z` Undo).
- **Drawings & Annotations**: click and drag existing callouts, trendlines, pivot lines, or zones directly on the canvas.

| 키 / Key | 레이아웃 / Layout |
| --- | --- |
| `1` | TradingView Zen · 젠 |
| `2` | O'Neil Editorial Plate · 오닐 인쇄 도판 (`paper-classic`) |
| `3` | Anarchist Terminal · 아나키스트 터미널 |
| `4` | Motion / Shorts Studio · 모션 · 쇼츠 스튜디오 |

`E` 또는 `Esc`는 `🔒 Locked`로 돌아간다. `1`~`4`는 `🔓 Unlocked`에서만 동작한다.

`E` or `Esc` returns to `🔒 Locked`. Keys `1`–`4` act only while `🔓 Unlocked`.

**버튼 × `wat>`.** 헤더 버튼과 하단 `wat>` 한 줄이 같은 장면(`scene.wat.json`)을 고친다. 빈 입력에서 `⌘K` / `Ctrl+K`는 명령 팔레트를 연다. 대답은 말풍선이고, 그 안에 방금 한 명령에 맞는 칩·슬라이더·토글이 붙는다. 변경은 검증된 패치 하나이고, `⌘Z` / `Ctrl+Z` 한 번으로 되돌린다.

**Buttons × `wat>`.** Header buttons and the one-line `wat>` bar edit the same scene (`scene.wat.json`). On an empty bar, `⌘K` / `Ctrl+K` opens the command palette. The reply is a bubble with inline controls matched to that command. Each change is one validated patch. `⌘Z` / `Ctrl+Z` undoes it.

**3단 AI 연결 / 3-Tier AI Connect (Zero Server).**

1. **로컬 즉시 파서 / Local parser (default).** 0ms, free, 71+ English & Korean rules → validated scene patch. Zero model calls, zero external requests.
2. **내 API 키 브라우저 직결 / Direct Browser BYOK (6 providers).** Optional direct calls from your browser to **Google Gemini, OpenAI (GPT), Anthropic (Claude), xAI (Grok), OpenRouter, or local Ollama** when local rules don't match. Keys stay in session memory by default (optional `localStorage` opt-in) and are never exported into `.wat.json` or Google Drive.
3. **0설정 웹 AI 핸드오프 / Zero-setup Web AI Handoff.** Copy prompt + `scene.wat.json` + indicators and open ChatGPT, Gemini, Claude, or Grok in one click; paste back JSON for copy-validated atomic apply.
4. **`wat-mcp` / Local pairing.** Optional local agent over `ws://127.0.0.1` with one-time pairing code. Spec: [docs/06-wat-mcp-bridge-spec.md](docs/06-wat-mcp-bridge-spec.md).

**내 저장소 / Bring your own storage.** Google Drive는 원할 때만 지연 로드되고, 스코프는 `drive.file` 하나다. 앱이 만드는 `WeAreAllTraders/` 폴더의 JSON만 읽고 쓴다. 더 넓은 권한이 오면 토큰을 즉시 취소한다. `.wat.json` 백업은 SHA-256이 맞을 때만 복원한다. 프라이빗 차트 팩(`.wat-pack.json`)은 사용자가 고른 파일에서만 읽히고, 공개 번들은 팩을 포함하지 않으며 페이지가 팩을 받아 오지 않는다.

**Your storage.** Google Drive loads only after you click Connect, and only with the `drive.file` scope. The app reads and writes JSON inside the `WeAreAllTraders/` folder it creates, and revokes the token if a broader scope comes back. A `.wat.json` backup restores only when its SHA-256 matches. A private chart pack (`.wat-pack.json`) is read only from a file you pick. The public bundle ships no pack, and the page never fetches one.

**연습과 반출 / Practice and export.**

- **60초 오늘의 블라인드 / Today's Blind (60s).** 티커·날짜·힌트를 숨긴 뒤, 봉인된 Entry / Wait / Stop을 피벗과 비교한다.
- **바 리플레이 / Bar replay.** 커서 뒤의 봉은 읽지도, 축척하지도, 그리지 않고, 목록과 추출에서도 빠진다.
- **지표 스크립트 / Script indicators.** CSP로 격리된 iframe와 Blob Worker에서 실행되고, 1,500ms를 넘기면 멈춘다. DOM·쿠키·네트워크에 닿지 않는다.
- **추출 / Export.** 같은 캔버스가 16:9, 9:16, 1:1 PNG와 WebM을 만든다.
- **배포 형태 / How it ships (PWA).** 정적 파일 + 동일 오리진 경량 PWA(`manifest.json`, `sw.js`). 외부 요청을 가로채지 않으며 설치 바이너리나 백그라운드 자동 업데이트가 없다. Static files + lightweight same-origin PWA (`manifest.json`, `sw.js`). Never intercepts external requests; no installers or silent auto-updates.

기계가 읽는 입구는 [app/llms.txt](app/llms.txt), 장면·딥링크·`window.WAT` 규격은 [docs/05-ai-native-chart-spec.md](docs/05-ai-native-chart-spec.md), 화면 토큰은 [DESIGN.md](DESIGN.md)에 있다.

Machines start at [app/llms.txt](app/llms.txt). Scene, deep links, and `window.WAT` are specified in [docs/05-ai-native-chart-spec.md](docs/05-ai-native-chart-spec.md). Visual tokens live in [DESIGN.md](DESIGN.md).

## 로컬 실행과 검증 / Run and verify

저장소 루트에서:

From the repository root:

```bash
python3 scripts/serve_local.py
```

기본 주소는 `http://localhost:8848/historicalcharts/`다. 서버는 `127.0.0.1`만 연다. `Ctrl+C`로 멈춘다.

The default URL is `http://localhost:8848/historicalcharts/`. The server binds to `127.0.0.1` only. `Ctrl+C` stops it.

```bash
python3 scripts/verify_public_bundle.py
node --test scripts/wat_mcp_bridge.test.mjs
```

`verify_public_bundle.py`는 공개 정적 번들(`app/`)만 검사한다. 내부 절대 경로, 자격 증명 형태, 합성 표본 이외의 시세 흔적을 거부한다.

`verify_public_bundle.py` checks only the public static bundle (`app/`). It rejects internal absolute paths, credential-shaped strings, and quotes outside the synthetic fixtures.

## 문서 / Docs

| 문서 / Doc | 내용 / What it is |
| --- | --- |
| [SECURITY.md](SECURITY.md) | 6대 불변 원칙, DevTools 자가검증, 비공개 제보 |
| [DESIGN.md](DESIGN.md) | 잉크 블랙 · 본 타입 · 2-Layer · `objective = love` |
| [app/llms.txt](app/llms.txt) | 에이전트용 제품 표면 |
| [docs/05-ai-native-chart-spec.md](docs/05-ai-native-chart-spec.md) | AI-Native 차트 규격 |
| [docs/06-wat-mcp-bridge-spec.md](docs/06-wat-mcp-bridge-spec.md) | `wat-mcp` 로컬 페어링 |
| [LICENSE](LICENSE) | MIT, 그리고 데이터 자산 주석 |

## 라이선스 / License

세 층으로 나뉜다. Three layers:

| 대상 / Subject | 라이선스 / License |
| --- | --- |
| 애플리케이션 코드 (`app/`, `scripts/`) | [MIT](LICENSE) |
| 합성 표본 (`app/data/charts/SYN-*`) | CC0-1.0 Universal (Public Domain) |
| 이후 릴리스에 들어오는 제3자 시세·펀더멘털 | 해당 자료의 개별 라이선스. `app/data/manifest.json`에 적는다. |

코드 저작권은 Copyright (c) 2026 We Are All Traders Contributors.

## 면책 / Disclaimer

교육·연구용 가상 연습 도구다. 투자 권유, 종목 추천, 개인 자문이 아니다. 종이 매매(B 매수, V 50% 매도, X 청산)와 1% 위험 패드는 시뮬레이션이며 증권사로 주문을 보내지 않는다. 합성 표본으로 나온 손익은 과거·미래의 실제 시장이 아니다.

This is an educational and research simulator. It is not an offer to buy or sell, a recommendation, or personal advice. Paper trades (B buy, V sell 50%, X close) and the 1% risk pad never send an order to a broker. Results on synthetic fixtures are not a real market, past or future.
