# 03. 로컬 퍼스트 기술 아키텍처

## 실행 경계와 정적 배포

```mermaid
flowchart LR
  P[Cloudflare Pages 앱과 초기 데이터] --> W[브라우저 워크스페이스]
  D[R2 공개 데이터 CDN] --> W
  W <--> I[(IndexedDB)]
  W <--> F[사용자 백업 및 책 파일]
  B[사용자가 실행한 로컬 브릿지] --> W
  B <--> S[허용된 증권사 API]
  W --> C[외부 결제 페이지]
```

`https://wearealltraders.org`를 공식 앱 오리진으로 사용한다. .org 해적 공공재의 장기 접근 원칙을 버전 고정 데이터, 공개 스키마와 정적 호스팅으로 구현한다. 서버 비용 목표는 상시 앱 서버와 사용자 데이터베이스 0이다. Phase 1은 의존성이 적은 TypeScript 정적 앱과 세션 단위 JSON부터 Pages에서 같은 오리진으로 제공한다. `/historicalcharts/:chartId`는 승인 카탈로그로 정적 HTML 진입점을 생성해 새로고침과 직접 링크가 동작하게 한다. 미등록 ID는 404를 표시한다. `/data`에서 파일 크기·해시·릴리스·출처를 노출한다. 파일당 25 MiB와 Free 파일 수 2만 개 한도를 지키고 초기 JS+CSS 전송 목표는 gzip 150 KiB 이하다. [Pages 한도](https://developers.cloudflare.com/pages/platform/limits/)

자료가 늘면 공개 전용 R2 버킷에 `releases/<releaseId>/...`를 먼저 올리고 `data.wearealltraders.org` 커스텀 도메인으로 제공한다. 개발용 `r2.dev`는 끈다. 데이터 해시 검증 뒤 짧은 TTL의 `/api/v1/index.json`을 갱신한다. 버전 고정 데이터는 긴 캐시 수명과 immutable 정책을 쓰고 심각한 정정·권리 철회 때 R2·CDN·앱 manifest를 함께 갱신한다. 쓰기 자격증명은 릴리스 환경에서 최소 버킷 권한으로 관리한다. CORS는 제품 오리진의 GET·HEAD를 허용하고 공개 파일 자체는 독립적으로 다운로드할 수 있게 한다. `_headers`로 스크립트·연결 허용 오리진을 제한하고 `Referrer-Policy: no-referrer`를 적용한다. 공개 앱 데이터 캐시와 개인 작업 저장소는 별도이며, 서비스 워커는 도입 시 공개 정적 파일만 캐시한다. [R2 캐시](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/), [R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/)

`/llms.txt`·`/llms-full.txt`와 `/api/v1/…`는 공개 manifest에서 생성하는 정적 파일이다. API·딥링크·브라우저 도구는 같은 릴리스 ID와 봉 식별자를 공유한다. `window.WAT`와 선택적 WebMCP는 공통 명령 처리기에서 공개 조회와 제한된 로컬 조작을 수행한다. 계좌용 로컬 브릿지는 별도 데이터 경계다. [AI-Native 차트 규격](05-ai-native-chart-spec.md)

## 공통 데이터 계약

`ChartV1`은 `version: 1, chartId, instrumentId, symbol, exchange, timeZone, currency, interval, priceBasis, sourceId, bars, annotations`를 가진다. 공개 차트 참조는 `{releaseId, chartId, interval}`, 개인 차트는 `{localChartId, revision, interval}`이다. 버전이나 소스를 바꾸면 동일한 날짜라도 원래 세션을 자동 덮어쓰지 않는다.

| 계약 | 정의 |
| --- | --- |
| 봉 | `{date, o, h, l, c, v}`. 날짜는 거래소 현지 ISO 날짜, 주봉은 실제 마지막 세션. 내부 숫자 결측은 `null`, CSV는 빈칸. 공개 교환 형식은 문서 05에 따라 값을 십진 문자열로 직렬화한다. OHLC는 일관된 가격 단위, `v`는 주식 수 또는 manifest에 기재된 단위. HLC 차트는 `o: null`을 쓴다. 완전 결측 구간은 간격으로 표현한다. |
| 시세·방법론 | `priceBasis`는 `raw` 또는 `splitAdjusted`. 원시와 조정 계열을 혼합하지 않는다. 주봉을 집계하면 처음 O, 최고 H, 최저 L, 마지막 C, V 합계를 동일한 캘린더와 조정 기준에서 산출한다. 휴장과 데이터 공백은 구분한다. MA의 완전한 창, RS 벤치마크 ID와 기준일, 볼륨 단위를 기록한다. |
| 이벤트 | `{id, kind, effectiveDate, knownAt, sourceId, ...}`. 분할 비율, 실적 분기 종료일·공개일을 별도 필드로 보관한다. 리플레이에는 `knownAt` 기준으로만 표시한다. |
| 주석 | `{id, kind, tag, startDate, endDate?, price?, endPrice?, text?, knownAt?, ruleId?, ruleVersion?}`. `kind`는 `note\|range\|line\|tag`를 허용한다. 사용자 입력은 텍스트로 렌더링하고 날짜·가격으로 투영한다. 공개 태그는 독립 작성·검토와 `knownAt`이 필요하다. |
| Manifest | `schemaVersion, releaseId, generatedAt, charts[], files[], sources[]`. 파일마다 경로·SHA-256·크기·형식·행 수·권리 ID, 소스별 공개 범위·방법론 버전과 표시 문구. 내부 계약 및 원본 경로는 비공개다. |

CSV 최소 헤더는 `date,o,h,l,c,v`다. 업로더가 종목/거래소·시간대·타임프레임·통화·조정 기준·거래량 단위를 확인하고, 시가 미보유 시 빈칸을 허용한다. JSON은 `ChartV1`과 선택 주석을 직접 담는다. 업로드를 로컬에서 파싱해 UTF-8/BOM, CSV 따옴표·헤더, 중복 날짜·정렬, 비유한 값·음수 거래량, OHLC 역전, 주기 및 조정 기준을 검증한다. 표시 이름에 HTML을 실행하지 않는다. 내보내는 CSV의 자유 입력 문자열은 스프레드시트 수식으로 실행되지 않게 처리한다. Phase 1 제안 한도는 파일 15 MiB 및 10만 봉이다. 검증 결과와 적용받는 권리 범위를 미리 보여준 뒤 한 번의 저장으로 반영한다. 공개 기여는 로컬 업로더와 별도 심사 절차를 거친다.

## IndexedDB와 이동성

DB `wat`, 정수 DB 버전과 별도 파일 스키마 버전을 관리한다. 시간은 UTC ISO, 금액·수량은 반올림 규칙을 가진 십진 문자열로 저장하고 렌더링 시에만 숫자로 변환한다. 사용자 엔터티는 UUID, `revision`, `updatedAt`으로 식별한다. 공개 데이터를 참조하는 개인 데이터는 버전을 포함하며, 버전이 사라지면 기록을 보존하고 차트 연결을 재선택할 수 있다.

| 저장소 | 키 및 색인 | 데이터 |
| --- | --- | --- |
| `settings` | `key` | 언어·테마·차트 설정·백업 알림·선택적 기능 설정 |
| `watchlists` | `id` | 사용자 목록과 공개/개인 차트 참조·정렬 |
| `marks` | `id`, `[chartKey, startDate]` | 메모·드로잉·태그, 가격 및 날짜 좌표 |
| `userCharts` / `barChunks` | `id` / `[chartId, revision, chunk]` | 메타데이터·출처·권리 범위, 월 또는 고정 행 단위 데이터 |
| `replayRuns` / `simEvents` | `id` / `[runId, sequence]` | 구간·커서·규칙·가상 주문과 체결·취소·수수료·시드 |
| `journal` | `id`, `[chartKey, eventDate]` | 계획·실행·회고, 위험액, 체결과 차트 참조 |
| `portfolios` / `positions` | `id` / `[portfolioId, positionId]` | 수기 포트폴리오와 계산 결과. 별도 승인 시 로컬 계좌 요약 반영 |
| `bookState` / `meta` | `[bookId, edition]` / `key` | 페이지·퀴즈·독서 노트 / 활성 복원 세대·마이그레이션 상태 |

마이그레이션은 additive 변경부터 적용하고 큰 변환은 재시도 가능한 배치로 처리한다. 여러 탭은 버전 변경에서 기존 연결을 닫고 리프레시한다. 쓰기 시 트랜잭션 안에서 예상 리비전을 비교해 동시 수정으로 인한 덮어쓰기를 막고 `BroadcastChannel`로 갱신을 알린다. 재생 구성과 이벤트 저장은 같은 트랜잭션에서 반영하고 주문 이벤트 ID로 재시도를 중복 제거한다. 저장 용량·영속화 지원을 확인하고 공간 부족 시 원본 데이터 보존과 백업 안내를 우선한다.

**`.wat.json`**은 `{format:"wat-backup",schemaVersion,exportedAt,records,integrity}`의 UTF-8 스냅샷이다. 원클릭으로 설정·관심종목·메모·매매·사용자 차트·복기와 책 상태를 내보내고, 가져오기는 검증 후 적용한다. 공개 데이터는 번들 대신 참조를 저장하며, 제한 피드·브릿지 토큰·계좌번호·키는 기본 제외다. 체크섬은 손상 검사용이다. 가져오기는 손상·크기·버전·참조 무결성을 먼저 확인한다. 병합은 UUID와 리비전을 비교하며 양쪽에서 수정된 기록은 충돌본 미리보기로 보존한다. 전체 복원은 임시 세대에 기록하고 활성 포인터를 트랜잭션으로 전환한다. 완료 전 실패는 기존 상태에서 계속할 수 있다. 브라우저 데이터 삭제·프로필 변경에 대비해 새 기기 복원과 기존 버전 가져오기를 릴리스마다 검증한다.

**선택적 E2E 파일 동기화**는 사용자가 관리하는 폴더에 암호화 스냅샷을 저장하고 다른 기기에서 같은 암호로 여는 방식부터 시작한다. 브라우저의 파일 접근 권한과 지원 여부에 따라 수동 다운로드·가져오기를 제공한다. Web Crypto의 AES-GCM과 매 암호화 고유 nonce, 암호 기반 키 도출의 salt·비용·알고리즘 버전을 쓰고 헤더의 포맷 정보를 인증 데이터로 묶는다. 키와 암호는 파일·공유 스토리지로 보내지 않는다. 파일명·시각 등 메타데이터는 외부에 드러날 수 있다. 부모 스냅샷 ID를 기록하고 동시 편집은 두 버전을 보존해 명시적으로 병합한다. 암호를 잃었을 때 복원 경로는 사용자가 별도 보관한 키 또는 백업이다.

`.wat.json` 전체 백업과 AI 복기 입력 파일은 별도 포맷이다. 복기 내보내기는 사용자가 고른 실행·지표·규칙만 포함하고, 피드백은 차트 참조와 원본 해시를 검증한 뒤 별도 마커로 미리 본다. [복기 교환 규격](05-ai-native-chart-spec.md#ai-매매-복기-라운드트립)

## 렌더러와 리플레이

| 단계 | 구현 | 통과 기준 |
| --- | --- | --- |
| 1 | 검증허브에서 `element`, `path`, 세션 이동·줌/팬, 리플레이 조작 UX를 참고한다. 주봉 `chartOpen`/원본 좌표 렌더링, `loadDailyChart`의 JS 전역 주입, `drawReplay`의 클리핑 의존을 새 데이터 모델로 치환한다. SVG로 HLC/OHLC와 거래량·지표를 직접 투영한다. | 1천 봉급 차트에서 대화형 줌/팬. 일봉 불가 사례는 주봉 상태와 이유를 표시한다. |
| 2 | `ChartRenderer`의 `setSeries`, `setViewport`, `project/unproject`, `setCursor`, `dispose` 경계를 통해 Canvas 기반 `lightweight-charts`를 먼저 평가한다. SVG 오버레이는 동일 날짜·가격 변환을 사용한다. 대량 봉·멀티패널 성능 한계가 측정되면 해당 계층을 커스텀 Canvas/WebGL로 교체한다. | 중급 기준 기기에서 1만 봉·3개 지표·드로잉 50개, 팬/줌 중 프레임 p95 33 ms 이내 목표. 접근성 표·키보드 조작 검증. |

지표와 드로잉은 버전이 지정된 등록 모듈로 추가한다. 지표는 읽기 전용 봉과 선언된 파라미터에서 배열을 반환한다. 드로잉은 좌표·스타일·히트 영역을 반환한다. 가져온 파일이나 책은 실행 플러그인을 등록하지 못한다. `lightweight-charts` 사용 시 고정 버전의 Apache-2.0·NOTICE·사용자 화면 귀속 요구를 확인한다. [공식 소스와 라이선스](https://github.com/tradingview/lightweight-charts)

리플레이 상태는 `datasetRef + rulesVersion + cursor + simEvents`로 재현한다. 뷰·축 자동 범위·툴팁·지표·주석에는 커서 이하의 데이터만 전달한다. 시장가 주문은 현재 봉이 닫힌 뒤 다음 봉 시가에 비용·슬리피지를 적용한다. 시가 없는 주봉 모드에서는 다음 종가 체결로 고정하고 보이는 화면에 표시한다. 결측 또는 다음 봉이 없으면 체결 대기로 남긴다. 지표는 사전 확보한 과거 창만 사용한다. 분할 미반영의 원시 계열은 효력일에 수량·단가를 일관되게 변환하거나 이벤트가 지원될 때까지 해당 구간의 매매를 막는다. 조정 시세에서 분할을 이중 적용하지 않는다. 점수와 결과는 규칙 버전에 고정하며 미래 시세가 포함된 다운로드 파일은 대회 무결성의 근거로 쓸 수 없다.

## COVE 멀티 증권사 로컬 브릿지

읽기 전용으로 확인한 Kiwoom-Connect v4.2.1은 Mac의 기존 키움 CLI를 호출한다. Python이 `127.0.0.1:8765`에서 로컬 페이지와 SSE를 제공하며, 연결 페이지가 고정된 기존 COVE 주소로 스냅샷·하트비트를 `postMessage` 한다. 현재 동작은 로컬 연결·계좌 조회 패턴의 참고점이다. 기존 사이트, 로그인 흐름, 토큰을 URL에 전달하는 방식은 새 통합의 전제로 삼지 않는다.

| 경계 | Phase 3 기본 설계 |
| --- | --- |
| 연결 | 로컬 앱이 loopback에만 바인딩하고 임시 세션을 만든다. 사용자가 승인한 로컬 창에서 앱 탭을 열고, 양쪽은 사전에 허용한 `https://wearealltraders.org`와 해당 로컬 창의 정확한 `origin`·창 참조·프로토콜 버전·단기 nonce를 확인한 뒤 탭에 묶인 `MessageChannel`을 수립한다. 연결 종료·만료·탭 변경 후 재승인한다. |
| 로컬 HTTP와 인증 | Host·Origin 허용 목록, 로컬 UI와 조회 API의 세션 검증, CSRF 방어, 요청 한도와 짧은 세션 수명. 비밀을 URL·로그에 넣지 않고 브로커 키는 로컬 OS 자격증명 저장소에 둔다. 앱에서 브릿지에 직접 브라우저 교차 오리진 요청을 보내는 경로는 기본값에 두지 않는다. |
| 어댑터 | `capabilities`, `connect`, `getBalances`, `getPositions`, `getFills(cursor)`, `disconnect`. 허용된 정적 API·CLI 명령만 호출하고 명령·임의 URL 전달 기능을 두지 않는다. 키움 CLI/REST를 먼저, 한투 Open API와 IBKR 공식 Gateway 등은 계정 요건·권한·배포 계약을 확인한 뒤 추가한다. |
| 데이터 | 메시지는 `{version, seq, asOf, broker, accountAlias, balances, positions, fills, cursor, status}`. 계좌번호·비밀키·원시 오류는 브라우저에 보내지 않는다. 종목 ID·통화·수량 부호·수수료·시각을 정규화한다. 페이지 재시도로 동일 체결이 들어오면 공급자 체결 ID와 로컬 계좌 별칭으로 중복 제거한다. |
| 동작 | 조회 전용 어댑터를 별도 배포하고 주문 호출 경로를 넣지 않는다. 기본은 메모리 미리보기이며 필요한 계좌 요약만 사용자가 로컬에 저장한다. 연결 종료·만료·갱신 실패를 표시하고 오래된 잔고를 최신처럼 사용하지 않는다. 브라우저 연결이 어려운 경우 로컬 CSV 스냅샷을 사용한다. |
| 인수 | 모의 응답으로 정상·실패·만료·전환·중복 체결 검증. 실제 연결은 지정 계정의 읽기 전용 검수와 네트워크 점검 이후 허용한다. 브릿지 배포는 서명·버전 고정·사용자 승인 업데이트를 점검한다. |

[키움 REST API](https://openapi.kiwoom.com/intro/serviceInfo), [한국투자 Open API](https://apiportal.koreainvestment.com/apiservice), [IBKR 공식 접근 요건](https://www.interactivebrokers.com/support/faq/content/apply-rest-web-api-29950119)

## 살아있는 차트 전자책 `.watbook`

`.watbook` v1은 ZIP 컨테이너다. `manifest.json`, `chapters/*.md`, 선택적 `assets/`와 `datasets/`로 구성한다. manifest는 `bookId, edition, formatVersion, title, creators, permissions, chapters, datasets, files`를 포함하고 파일별 해시·크기·MIME과 각 데이터의 공개/번들 권리를 기록한다. Markdown을 기본 교환 포맷으로 둔다. 저자 도구에서 MDX를 지원하더라도 허용된 선언적 컴포넌트만 정적 블록으로 변환한다. 배포된 책은 코드와 원시 HTML을 실행하지 않는다.

저자 원고 예시에서 아래 블록은 이미 등록된 데이터와 책의 미션 정의를 참조한다.

````md
```wat-chart
{
  "id": "ch2-breakout",
  "datasetRef": {"releaseId":"demo-v1","chartId":"SYN-001","interval":"1d"},
  "zoom": {"from":"2020-02-03","to":"2020-04-30"},
  "replay": {"start":"2020-03-09","end":"2020-04-30","rulesVersion":"sim-1"},
  "quizId": "q2",
  "missionId": "risk-budget-01",
  "fallback": "2장 차트 표와 해설"
}
```
````

퀴즈는 오프라인 채점이 가능한 문항·선택지·해설·공개 시점을 가진다. 미션은 초기 자본, 거래 가능 구간, 주문·수수료 모델, 위험 예산, 종료 조건, 평가 기준을 선언한다. 책 전용 세션은 공용 시뮬레이터를 쓰며 책의 퀴즈·체결 결과는 로컬 저장소에 남는다. 확대 상태와 리플레이 진행을 독서 위치로 복원한다. 고정 리비전의 출처 있는 파일을 번들한 책은 오프라인에서 동작한다. 외부 공개 자료만 참조한 경우 먼저 내려받기를 안내하고 실패할 때 텍스트·데이터 표를 제공한다.

가져오기는 ZIP 경로 이탈, 중복 경로·심볼릭 링크·해시 불일치, 비정상 압축률·파일 수·총 해제 용량을 검사한다. 스키마와 Markdown 요소의 허용 목록으로 브라우저 실행과 원격 리소스 요청을 제한하고 승인된 데이터 출처만 해석한다. 초기 한도는 압축 50 MiB·해제 200 MiB·파일 500개로 제안한다. 저자 도구는 미리보기 → 권리 점검 → 패키지 생성 → 동일 리더 검증을 수행한다. 판매는 외부 결제로 파일을 전달하며 앱 계정을 열지 않고 구매 파일을 읽을 수 있게 한다.
