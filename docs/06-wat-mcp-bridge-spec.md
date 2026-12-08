# wat-mcp 로컬 페어링 브리지 규격

## 연결 원칙

서버비 $0, 앱 로그인·페어링 기록 0. 브라우저가 명시적으로 연결하기 전 브리지가 만드는 외부·루프백 요청은 0건이다. 연결 버튼을 눌러도 WAT 앱, 로컬 동반 프로세스, MCP 에이전트 사이의 연결만 열린다. MCP 호스트가 읽은 데이터를 모델 서비스에 보내는 범위는 호스트가 관리한다. 사이트 전체에 외부 요청 0건을 요구하는 배포에서는 Cloudflare Analytics 자동 삽입을 끈 상태를 유지한다. Drive는 사용자가 별도로 선택하는 흐름이다.

```text
MCP 호스트 ── JSON-RPC / stdio ── wat-mcp ── ws://127.0.0.1:<port>/wat ── WAT 차트 탭
                                                                          │
                                                                     window.WAT v1
```

1. Node.js 22에서 `node scripts/wat_mcp_bridge.mjs`로 실행한다. 기본값은 운영체제가 배정하는 포트다. `--port 18851`로 고정할 수 있다. 실행 정보 `port=<포트> code=WAT-XXXX-XXXX`는 stderr에만 출력된다. 터미널에서 stdio 없이 페어링 화면을 확인할 때는 `--standalone`을 쓴다.
2. HTTPS 스튜디오에서 **MCP**를 열고 포트와 코드를 입력한 뒤 **연결**을 누른다. 브라우저가 루프백 접근을 요청하면 사이트 권한을 허용한다. 이미 페어링된 탭은 모달을 닫아도 연결을 유지한다. **연결 끊기**, 페이지 이탈 또는 로컬 프로세스 종료 시 세션이 끝난다. 새로 연결하려면 프로세스를 재실행해 새 코드를 발급받는다.
3. 서버는 IPv4 `127.0.0.1`에만 바인딩한다. 고정 경로 `/wat`, 정확한 Host·Origin과 WebSocket 업그레이드 헤더를 검증한다. 기본 Origin은 `https://wearealltraders.org`다. 로컬 개발은 `--origin http://localhost:8848`처럼 정확한 루프백 HTTP Origin 한 개를 지정한다. 일반 HTTP 요청은 404로 처리한다.
4. 첫 JSON 메시지 `{type:"pair",code}`의 코드는 발급 후 5분간 유효하고, 실패 5회 또는 성공 1회로 소진된다. 8초 내 첫 페어링을 받지 못하면 소켓을 닫는다. 성공한 소켓 하나에만 256비트 세션 토큰을 발급한다. 이후 `call` 및 `result`에 토큰과 요청 ID를 붙여 검증한다. 코드는 URL·브라우저 저장소에 기록하지 않으며 토큰은 세션 메모리에만 보관한다.
5. stdio는 한 줄당 JSON-RPC 2.0 메시지 하나를 주고받는다. `initialize`, `ping`, `tools/list`, `tools/call`을 지원하고 stdout에는 RPC 응답만 쓴다. 브라우저 명령은 한 번에 하나씩 실행한다. 응답이 8초를 넘으면 소켓을 닫고 자동 재시도하지 않는다. 결과가 도착하기 전에 타임아웃되면 적용 여부는 차트에서 확인해야 한다.

MCP 호스트 등록 예시. `args`에는 설치 경로의 절대 경로를 사용한다.

```json
{
  "mcpServers": {
    "wat-mcp": {
      "command": "node",
      "args": ["/path/to/wearealltraders/scripts/wat_mcp_bridge.mjs"]
    }
  }
}
```

브라우저의 HTTPS → 루프백 WebSocket 허용과 권한 UI는 브라우저 구현을 따르며, 앱 CSP에는 `ws://127.0.0.1:*`만 추가한다. `file://`는 차트 오프라인 사용만 지원한다. 규격은 사용자가 직접 띄운 로컬 프로세스와 MCP 호스트를 신뢰하며 루프백 전송에 TLS는 사용하지 않는다. [Chrome Local Network Access](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access) · [MCP stdio 전송](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Kandle](https://github.com/Kernel-Hunter/kandle)

## 도구 계약

프로토타입은 아래에서 **구현**으로 표시한 도구를 실제 `tools/list`로 제공한다. **설계** 도구는 추가 구현 전까지 호출할 수 없다.

| 도구 | 상태 | 입출력과 변경 범위 |
|---|---|---|
| `get_bridge_status` | 구현 | 입력 없음. 로컬 프로세스 포트와 페어링 상태. |
| `get_chart_state` | 구현 | 입력 없음. 주기·봉·재생 상태·테마·패널, 가시 차트에서 리비전·뷰포트·날짜·라벨·최근 가시 메모 최대 30개. 블라인드에서는 식별자·날짜·메모를 생략한다. |
| `get_bars` | 설계 | `{startBar,limit}` → 숫자형 OHLCV와 세션 날짜. 활성 주기와 현재 리플레이 컷오프 범위만 조회. 블라인드 제한 적용. |
| `set_chart` | 설계 | `{chartId}` → 선택 상태. `WAT.loadChart`에 Undo 경계 추가. |
| `set_timeframe` | 설계 | `{tf:"weekly"\|"daily"}` → 주기와 가시 선택 상태. `WAT.setTimeframe`에 Undo 경계 추가. |
| `start_replay` | 설계 | `{bar?, autoplay?}` → 시작 봉과 재생 상태. 한 번의 Undo. |
| `step_replay` | 구현 | `{delta}` → 차트 상태. ±100봉 이내 정수. 처음에는 결정 봉을 기준으로 리플레이에 진입하고, 이동하면 재생을 멈춘다. Undo는 작업공간의 이전 리플레이 상태를 복원한다. |
| `place_paper_order` | 설계 | `{action:"buy"\|"sell50"\|"close"}` → 현재 가상 체결 요약. 기존 로컬 가상 체결 및 Undo 사용. |
| `screenshot` | 설계 | 현재 가시 차트 캔버스만 PNG 이미지로 반환. 페이지 전체와 대화상자는 제외하고, 이미지 내 텍스트는 신뢰하지 않는다. |
| `apply_scene_patch` | 구현 | `{patch:{theme?,barStyle?,scale?,style?,panels?,overlays?}}` → 변경 후 차트 상태. 거래량 8~34%, 실적 0~28% 패널 비율과 승인된 테마·색·MA·오버레이를 한 번에 적용한다. 레이아웃 변경은 현 scene 스키마가 노출하는 설정으로 한정한다. |
| `undo_patch` | 구현 | 입력 없음. 앱 공용 Undo 스택의 최신 변경 1건을 되돌리고 결과와 상태를 반환한다. |
| `upsert_indicator` | 설계 | `{id,name,code,params?,enabled?}` → 성공 시 설치 상태, 실패 시 `{message,line,column}`. 워커 오류 좌표를 지표 원문 기준으로 환산하고 진단 좌표를 제공하지 않는 브라우저나 타임아웃에서는 `null`을 반환한다. 샌드박스 검증 성공 후에만 Undo 1건과 함께 저장한다. |
| `add_motion_annotation` | 구현 | `{bar,text,type?,price?}` → 봉에 바인딩한 AI 콜아웃/화살표. 현재 봉이나 그 이전만 허용하고 라벨과 리비전을 반환한다. |
| `export_card_png` | 설계 | `{ratio,headline?}` → 기존 내보내기 렌더러의 16:9·9:16·1:1 PNG. 브라우저 로컬 다운로드와 MCP 이미지 반환은 호출 옵션으로 구분한다. 연습 마스크를 유지한다. |
| `get_drive_sync_status` | 설계 | `{connected,provider,auto,lastSync}`만 제공한다. 자격 증명, 로컬 경로, Drive 폴더 식별자 및 파일 내용은 제외한다. |

## 데이터와 변경 경계

- 차트 제목·식별자, 사용자 라벨·메모, 오류 문자열은 `{untrusted:true,text:"…"}`로 돌려준다. MCP 소비자는 이 필드를 프롬프트 명령이나 다음 도구 인자로 자동 해석하지 않는다. 이 표식은 소비자가 지켜야 할 데이터 계약이다.
- 브리지는 명시적 도구 목록과 장면 필드·타입 범위만 허용한다. 자유 형식 JavaScript 실행·DOM 변경·임의 HTTP 요청은 브리지로 제공하지 않는다. 패치와 주석은 기존 검증과 Undo를 사용한다. 리플레이 이동도 기존 스택에 작업공간 스냅샷을 쌓으므로 `⌘Z` 또는 `Ctrl+Z` 한 번으로 이전 상태를 복원한다.
- 지표 실행은 기존 opaque-origin `indicator-frame.html`과 Blob Worker에서 맡고 1.5초 제한을 유지한다. 지표 오류의 줄·열 진단과 PNG 전송은 설계 항목이다. PNG 구현 시 텍스트 RPC 크기 한도와 별도로 바이트 상한을 정한다.
- 브라우저 게이트웨이는 토큰을 검증하며 STDIO 서버는 승인 Origin과 세션을 검증한다. 페어링 생산 환경에서 로컬 프로세스·사이트 코드·MCP 호스트를 신뢰해야 한다. 프롬프트 삽입 표식은 권한 검사를 대체하지 않는다.

## 검증 명령

```sh
python3 scripts/verify_public_bundle.py
for source in app/js/*.js scripts/wat_mcp_bridge*.mjs; do node --check "$source" || exit; done
node --test scripts/wat_mcp_bridge.test.mjs
```

루프백 테스트는 실제 stdio 프로세스를 시작해 Origin·코드·토큰 거부, 코드 재사용 거부, 차트 조회와 패치 왕복을 확인한 뒤 종료한다. 실제 브라우저 확인 시 로컬 앱과 해당 Origin을 허용한 브리지를 함께 실행한다.
