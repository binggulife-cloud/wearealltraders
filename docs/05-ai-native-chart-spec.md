# 05. AI-Native 차트 규격

공식 오리진은 `https://wearealltraders.org`다. 사람과 AI가 같은 릴리스의 봉·지표·타점을 읽고, 딥링크로 같은 장면을 열고, 사용자가 선택한 기록을 복기할 수 있게 한다. Lichess.org와 Archive.org에서 이어받은 개방·보존 원칙을 버전 고정 주소와 다운로드 가능한 포맷으로 구현한다. 표준화된 값·단위·출처를 직접 제공해 화면 OCR을 없앤다. 정확성의 범위는 UI·JSON·CSV 값의 재현 일치이며, 원자료의 결측과 AI의 해석 오류는 별도로 다룬다. [제품 지도](01-master-vision-and-product-map.md)

## 발견 경로와 정적 API

| 경로 | 응답과 역할 |
| --- | --- |
| `/llms.txt` | UTF-8 `text/plain` Markdown. H1, 인용문 요약, 섹션별 절대 URL 링크로 빠르게 탐색 |
| `/llms-full.txt` | UTF-8 `text/plain` Markdown. 이용 조건·데이터 사전·산식·딥링크·API·도구 등록 현황·복기 예제를 한 파일에 수록 |
| `/api/v1/index.json` | 현재 릴리스, 발행일, API 버전, 불변 manifest·스키마·정정 기록 URL |
| `/api/v1/releases/{releaseId}/manifest.json` | 차트별 식별자·기간·가용 타임프레임, 딥링크, 권리 ID, 파일 URL·미디어 타입·행 수·바이트 수·SHA-256, 지표 사양 |
| `/api/v1/releases/{releaseId}/charts/{chartId}/{tf}/{table}.{format}` | `tf`는 `daily` 또는 `weekly`, `table`은 `bars`·`entries`·`bases`, `format`은 `json` 또는 `csv`. 목록에 실린 조합만 제공 |
| `/api/v1/schemas/{name}.json` | 버전이 붙은 JSON Schema. 예: `bars-v1.json`, `entries-v1.json`, `bases-v1.json`, `review-result-v1.json` |

모두 조회용 정적 GET/HEAD다. JSON은 `application/json`, CSV는 `text/csv; charset=utf-8`로 제공한다. 미승인·미존재 경로는 404이며 앱 HTML 폴백을 적용하지 않는다. `index.json`과 두 텍스트 파일은 짧은 TTL과 ETag 검증, 릴리스별 데이터는 장기 캐시를 기본으로 한다. 권리 철회와 정정은 문서 02를 따른다. 페이지의 데이터 메뉴에도 발견 파일을 링크해 크롤러·사용자가 같은 시작점을 찾게 한다. R2 사용 시 manifest URL을 권위 있는 경로로 삼으며 API 클라이언트는 경로 템플릿을 추측해 우회하지 않는다.

`/llms.txt` 예시:

```text
# We Are All Traders
> 공개 역사 차트와 리플레이를 위한 .org 공공재. 공개 범위와 데이터 버전은 manifest에 명시합니다.

## Datasets
- [현재 릴리스](https://wearealltraders.org/api/v1/index.json): 카탈로그, 버전 고정 URL, 라이선스
- [데이터 안내](https://wearealltraders.org/data): 필드 정의, 출처, 정정 이력

## Agents
- [전체 규격](https://wearealltraders.org/llms-full.txt): API, 스키마, 딥링크, 지원 도구와 예제
- [합성 리플레이](https://wearealltraders.org/historicalcharts#chart=SYN-001&tf=daily&bar=120&play=1&hide=1): 차트 조작 규격 확인
```

공개 릴리스 manifest와 권리 목록에서 두 파일을 생성한다. 전체 문서에는 개별 봉 원문을 반복 싣는 대신 발행본과 예제의 URL을 싣는다. 합성 데모는 출시 시 `daily` 121개 이상이 있는 `SYN-001`이 실제로 발행된 경우에 링크한다. 내비게이션, 파일·스키마 예제, 도구 사용 가능 단계가 릴리스 상태와 일치하는지 CI에서 확인한다. `llms.txt`는 발견 제안 형식이다. 이용 허락과 수집 정책은 데이터별 라이선스와 공개 정책에서 확인한다. [llms.txt 제안](https://llmstxt.org/), [공개 기준](02-legal-copyright-data-guardrails.md)

## 기계 판독 데이터 v1

### 공통 봉과 정밀도

각 JSON 파일은 `{schemaVersion, releaseId, chartId, tf, rows}`다. CSV는 같은 행 집합을 고정 헤더·UTF-8·RFC 4180 인용 규칙으로 제공하며 파일 문맥은 manifest가 제공한다. `chartId`는 공개 사례 ID, `instrumentId`는 안정적인 종목 식별자다. `tf`의 `daily/weekly`는 문서 03 내부 `1d/1w`와 각각 대응한다. 봉은 실제 마지막 거래 세션의 `sessionDate` 순으로 나열한다. `bar`는 발행본·사례·타임프레임 안에서 0부터 시작하는 인덱스다. 안정적인 데이터 참조에 `releaseId + chartId + tf + sessionDate`를 사용한다. manifest에 거래소·장 시간대·통화·가격 조정·수량 단위·거래소 캘린더와 방법론 버전을 둔다.

가격·수량·지표 수치는 JSON에서 지수 표기 없는 십진 문자열이며 CSV에서 같은 문자 값이다. 지표 필드별 소수 자릿수·반올림 규칙은 manifest에서 선언한다. 정수 인덱스·기간은 JSON 정수다. 결측은 JSON `null`, CSV 빈 필드다. 문자열 필드에서 빈 문자열은 결측으로 예약한다. 가격·거래량을 0으로 채워 넣지 않는다. 원시·분할 조정 가격은 같은 계열에서 혼용하지 않는다. 렌더러는 지정 정밀도로 보여주고, 공개 텍스트 값과 비교·계산은 선언된 정밀도의 십진 연산으로 수행한다.

| 봉 필드 | 의미 |
| --- | --- |
| `bar,sessionDate,o,h,l,c,v` | OHLCV. 시가가 확인되지 않은 HLC는 `o=null`, `h/l/c`는 검증된 값만 사용. 공백 세션은 보간하지 않는다. `v`는 manifest의 단위 |
| `ma10,ma40,ma50,ma200` | 해당 타임프레임 봉의 종가 단순 평균. 일봉은 10·40·50·200거래일, 주봉은 10·40·50·200주. 현재 완료 봉 포함, 연속 기대 세션 창과 동일 조정 기준이 확보돼야 계산 |
| `rs` | `100 × (종목 종가 / 벤치마크 종가) / 기준 세션의 동일 비율`. manifest에 벤치마크 ID·통화 처리·결합 캘린더·기준 세션. 짝이 없는 날은 null |
| `volumeRatio` | 현재 거래량 ÷ 직전 N개 완료 봉의 거래량 평균. `N`은 manifest에 고정하며 주봉 기본 10, 일봉 기본 50. 현재 봉 제외, 분모 0·불완전 창은 null |

반올림·조정 방식·예열 기간이 바뀌면 릴리스와 방법론 버전을 갱신한다. `hide=1` 리플레이는 재생 커서 이후의 결과와 후일 공개된 태그·지표를 범위에서 제외한다. 조정이나 RS 정규화가 미래 사건·기준일에 의존할 때는 해당 값의 당시 가용성을 따로 기록하고 해당 커서에는 숨기거나 당시 기준으로 계산 가능한 시계열을 쓴다. 공개 다운로드 전체는 역사 연구용이며 리플레이의 미래 가리기는 뷰 상태다.

### 구조화 타점과 베이스

| 행 | JSON 키 순서와 CSV 헤더 | 검증 |
| --- | --- | --- |
| 타점 `entries` | `entryId,baseId,sessionDate,knownAt,tag,price,priceBasis,distMa10wPct,volumeRatio,ruleId,ruleVersion,confidence` | `entryId` 고유, `baseId`는 같은 차트·tf의 베이스 참조 또는 null. 태그는 방법론 열거값. `knownAt`은 최초로 표시 가능한 UTC 시각. `confidence`는 `confirmed`·`inferred` |
| 베이스 `bases` | `baseId,startDate,endDate,knownAt,kind,pivotPrice,depthPct,lengthBars,ruleId,ruleVersion,confidence` | 시작·종료는 포함 범위, 길이는 봉 인덱스 차이 + 1. 피벗과 깊이는 근거 있는 경우만 채운다. 종료 후 판정된 베이스는 `knownAt` 전 비표시 |

타점·베이스는 차트·타임프레임과 봉을 날짜로 연결한다. `priceBasis`는 관측 방식이 아니라 `raw` 또는 `splitAdjusted` 가격 조정 기준이다. 타점 가격의 산정 방법은 사이트 방법론의 `ruleId + ruleVersion`으로 밝힌다. `distMa10wPct`의 기준은 항상 10주선이다. 일봉 타점은 그 시점에 이미 닫힌 마지막 주봉의 `ma10`과 조인한다. 시점별 종가 시각을 확인할 수 없으면 해당 날짜 전까지 닫힌 주봉만 사용한다. 가격 기준 불일치나 MA 결측은 null이다. 태그와 베이스는 승인된 데이터와 독립 규칙으로 생성하며, 원문·인쇄 좌표·출판사 고유 등급을 상속하지 않는다. [기술 아키텍처](03-local-first-technical-architecture.md), [클린징 절차](02-legal-copyright-data-guardrails.md)

봉 JSON·CSV 대응 예시:

```json
{
  "schemaVersion": 1,
  "releaseId": "demo-v1",
  "chartId": "SYN-001",
  "tf": "daily",
  "rows": [
    {"bar":0,"sessionDate":"2020-01-02","o":"100.00","h":"102.00","l":"99.00","c":"101.00","v":"140000","ma10":null,"ma40":null,"ma50":null,"ma200":null,"rs":"100.00","volumeRatio":null}
  ]
}
```

```csv
bar,sessionDate,o,h,l,c,v,ma10,ma40,ma50,ma200,rs,volumeRatio
0,2020-01-02,100.00,102.00,99.00,101.00,140000,,,,,100.00,
```

타점·베이스의 CSV 예시다. JSON에서는 같은 헤더를 행 객체의 키로 쓰며 `lengthBars`를 정수, 결측을 `null`로 복원한다.

```csv
entryId,baseId,sessionDate,knownAt,tag,price,priceBasis,distMa10wPct,volumeRatio,ruleId,ruleVersion,confidence
E-001,B-001,2020-06-24,2020-06-24T20:00:00Z,1차 돌파,110.00,splitAdjusted,10.00,1.75,first-breakout,1,confirmed
```

```csv
baseId,startDate,endDate,knownAt,kind,pivotPrice,depthPct,lengthBars,ruleId,ruleVersion,confidence
B-001,2020-06-15,2020-06-23,2020-06-23T20:00:00Z,consolidation,108.00,7.50,7,consolidation,1,confirmed
```

`entryId`·`baseId`·`ruleId`·`ruleVersion`은 문자열이다. `sessionDate`·`startDate`·`endDate`는 ISO 날짜, `knownAt`은 UTC RFC 3339 시각이다. `price`와 `pivotPrice`는 같은 조정 단위, 이격과 깊이는 퍼센트 숫자, 거래량 배수는 무차원 십진 문자열이다. `depthPct`는 고점 대비 최대 하락폭을 양수로 표시한다. 열 헤더의 순서와 누락 표현은 v1에서 고정한다.

## URL 딥링크 프로토콜

`https://wearealltraders.org/historicalcharts#chart=SYN-001&tf=daily&bar=120&play=1&hide=1`

| 키 | 기본과 검증 |
| --- | --- |
| `chart` | 공개 manifest의 사례 ID 필수. 대소문자 구분 |
| `tf` | `daily` 또는 `weekly`. 생략 시 manifest의 기본 주기. 명시한 주기가 없으면 대체 옵션을 제시하고 자동 변경은 하지 않는다 |
| `bar` | 0부터 시작하는 비음수 정수. 생략 시 리플레이는 첫 봉, 일반 보기는 기본 위치. 범위 초과는 오류 |
| `play` | `1`은 리플레이 모드 진입과 지정 봉에서 일시정지, `0` 또는 생략은 탐색 모드. 타이머 재생은 UI 또는 명시적 `play()` 호출 |
| `hide` | `1`이면 커서 뒤의 봉·지표·타점·축 계산을 가린다. `play=1`일 때 기본값은 `1`. `play=0&hide=1`은 유효하지 않다 |
| `release` | 생략 시 현재 발행본, 명시 시 해당 불변 발행본. 공유 버튼은 항상 실제 `release`를 포함한다 |

fragment는 한 번 디코딩하고 허용 키·길이·형식·중복을 검증한다. 잘못된 인코딩, 중복 키, 미등록 값 또는 범위를 벗어난 봉은 오류를 표시하고 마지막 유효 상태를 보존한다. 직접 로드와 hash 변경은 동일 파서를 쓰며 성공 뒤에만 상태를 반영한다. 발행본이 철회되거나 없으면 상태를 명시하고 사용자가 최신 버전을 열도록 선택지를 제공한다. 공유 링크 생성기는 공개 ID와 위 키만 받으며 개인 차트·노트·계좌·복기 ID를 담지 않는다.

## 브라우저 Agent Bridge

`window.WAT`는 명시적으로 문서화한 v1 파사드다. `version`과 기능 목록을 공개하며 각 함수는 `Promise<{ok:true,data:T}|{ok:false,error:{code,message}}>`을 반환한다. 공개 도구 결과에는 릴리스·커서·상태 리비전을 싣고 DOM이나 저장소 참조를 반환하지 않는다.

| 함수 | 입력과 결과 | 실행 범위 |
| --- | --- | --- |
| `getState()` | 공개 차트 참조, 주기, `bar/sessionDate`, visible 범위, 재생 상태, `stateRevision`. 개인 화면은 `{scope:"private"}` | 읽기 |
| `loadChart({chartId,releaseId?})` | 승인 카탈로그를 확인해 초기 상태 반환 | 공개 차트 이동 |
| `setTimeframe({tf})` | 같은 날짜 또는 이전에 닫힌 봉으로 매핑. 불가 시 오류. 재생 일시정지 | 공개 뷰 조작 |
| `seek({bar?,sessionDate?})` | 둘 중 정확히 하나. 날짜는 정확히 일치하는 봉. 숨김 상태에서 미래 탐색은 사용자 승인 범위 안에서만 허용 | 공개 커서 이동 |
| `play({speed?})` / `pause()` | `speed`는 `0.5,1,2,4` 중 하나. 종료 봉 일시정지. 이미 해당 상태면 같은 결과 반환 | 공개 뷰 조작 |
| `addOverlay({chartRef,markers,requestId})` | 날짜·가격·태그와 텍스트만 허용. 결과는 임시 레이어 ID, 같은 요청 ID는 중복 생성 방지 | 세션 오버레이, 삭제 가능 |
| `exportData({format,table,from?,to?,cursor?,limit?})` | 활성 공개 차트의 가용 범위에 한해 데이터와 `nextCursor` 반환. 커서는 발행본·테이블·검색 범위·상태 리비전에 묶인 행 위치. 기본 200행, 최대 1,000행. `hide=1`이면 커서 및 `knownAt` 제한 | 읽기 |
| `importReview({reviewResult,requestId})` | 아래 피드백 스키마 검증 후 결과는 미리보기 ID. 개인 기록 연결과 지속 저장은 UI에서 확인 | 로컬 미리보기 |

사용자가 브라우저 도구 사용을 켜면 공개 읽기와 세션 오버레이를 제공한다. 차트 이동·재생·탐색은 차트 조작 권한을 켠 동안만 실행하고, 포커스된 UI에서 사용자가 중지·삭제할 수 있게 한다. 개인 화면에서 공개 화면으로 전환할 때 입력 중인 개인 작업이 있으면 사용자 확인을 먼저 받는다. 세션 오버레이는 새로고침 후 폐기한다. 입력은 엄격한 스키마, 허용 목록, 크기·호출 빈도, 선택한 릴리스와 차트 참조를 확인한다. 오버레이는 보고 있는 공개 차트의 가시 범위 안에만 놓고 최대 100개, 텍스트는 항목당 500자로 제한한다. 텍스트를 HTML로 해석하지 않는다. 오류 코드는 `INVALID_INPUT`, `NOT_FOUND`, `UNSUPPORTED_TIMEFRAME`, `OUT_OF_RANGE`, `OUT_OF_SCOPE`, `CONSENT_REQUIRED`, `STALE_STATE`, `RATE_LIMITED`다. 변경 요청은 실행 직전 선택된 차트와 리비전을 다시 확인하고 오래 걸린 요청이 취소·차트 이동 뒤에 반영되지 않게 한다.

WebMCP는 같은 명령·검증기를 사용하는 점진 확장이다. 지원 환경에서 `document.modelContext.registerTool`을 기능 감지하고 `wat_get_state`, `wat_load_chart` 등 제한된 함수만 제공한다. 각 도구는 JSON Schema, 권한 범위, 실패 코드와 반환 필드를 선언한다. 지원 시 브라우저가 전달한 취소 신호를 적용한다. 공개 읽기에서 비공개 작업의 존재·내용을 유추할 수 있는 값은 제거한다. `importReview`는 브라우저 UI가 발급한 미리보기 승인 흐름에 의존하며 초기 WebMCP 목록에서는 제외한다. 미지원 브라우저는 UI·정적 API·딥링크와 공개 `window.WAT` 경로를 사용한다. [Chrome WebMCP API 업데이트](https://developer.chrome.com/docs/ai/webmcp/updates)

Agent Bridge 자체에는 외부 전송·임의 네트워크 호출·계좌 조회·실제 주문 기능을 두지 않는다. 개인 장부·BYOK·증권사 정보는 도구의 입력과 결과에서 제외한다. 공개 결과는 사용자의 브라우저 에이전트가 자체 서비스에서 처리할 수 있으므로 도구 활성화 화면에 그 범위를 알린다. 같은 오리진 스크립트는 앱 코드와 같은 권한을 가질 수 있다. `window.WAT` 파사드를 보안 샌드박스로 간주하지 않고, 신뢰한 코드만 배포하며 CSP와 스크립트 의존성 검토를 적용한다.

## AI 매매 복기 라운드트립

1. 사용자가 로컬 `.wat.json` 백업을 복원하거나 현재 장부에서 복기 대상 실행을 고른다. **복기 내보내기** 화면에서 포함 행·필드를 미리 본다. 전체 백업, 계좌·식별정보, 자유 메모, 비밀키와 이용 제한 시세는 기본 입력에서 제외한다.
2. 선택 범위를 `wat-review-request` v1 JSON으로 내보낸다. 로컬 분석기를 기본 흐름으로 두고, 외부 도구를 원하는 경우 사용자가 내보낸 파일을 직접 전달한다. 앱과 브릿지는 자동으로 전송하지 않는다.
3. 분석기는 당시 확인 가능한 규칙과 지표로 패턴을 계산하고 `wat-review-result` v1을 생성한다. 봉이나 지표가 없으면 결과에 근거 부족으로 기록한다. 분석은 사전에 입력된 계획과 실제 실행을 비교하는 교육용 복기다.
4. 사용자가 결과 파일을 열어 마커·근거를 검토한다. 스키마·원본 요청 해시·차트 버전·봉 범위를 검증하고, 승인을 받은 마커만 별도 복기 레이어로 저장한다. 원래 매매 장부는 보존하고, 중복 결과는 `reviewId + markerId`로 병합 없이 건너뛴다.

**요청 필드**는 `format:"wat-review-request"`, `schemaVersion:1`, `reviewId`, `chartRef:{releaseId,chartId,tf}`, `rulesVersion`, `priceBasis`, `range:{from,to}`, `trades[]` 및 `indicatorContext[]`다. 각 `trade`는 가명 `tradeId, side, decisionAt, fillDate, fillPrice`와 선택적 `riskBudget,plannedStop,riskAtEntry,maxEntryDistMa10wPct`를 갖는다. `indicatorContext`는 `tradeId,ma10w,ma10wSessionDate,knownAt,volumeRatio`를 갖는다. 사설 차트 복기는 공개 `chartRef` 대신 파일 내부 일회용 `localRef`와 데이터 리비전을 쓴다. 매핑은 브라우저에만 유지하며, 보호된 시세를 포함할 수 없는 경우 계산된 허용 지표만 내보낸다. 결과 참조용 `requestSha256`은 내보낸 UTF-8 요청 파일 바이트의 SHA-256이다. 요청 파일 바이트와 해시는 앱의 로컬 기록에서 관리한다.

**산식과 실수 패턴**은 다음과 같이 재현한다.

- 10주선 이격은 `(fillPrice / ma10w − 1) × 100`이다. `ma10w`는 `decisionAt`에 이미 닫힌 마지막 주봉의 값이며 동일 조정 기준을 확인한다. 결과에는 기준 세션과 양쪽 가격을 기록한다.
- `extended-entry`는 사전 규칙의 이격 상한 초과, `risk-budget-breach`는 저장된 진입 위험액이 계획 한도를 초과한 경우다. 각 패턴에 규칙 버전·임계값·유효 표본의 ID를 단다. 계획이 없거나 손절·비용 가정이 부족하면 실수로 분류하지 않는다. 미래 수익이나 손실만으로 판단 시점의 실수를 단정하지 않는다.
- 마커는 `knownAt` 이후에 표시할 수 있다. 공개 리플레이 또는 책 미션에서 평가가 끝나기 전 복기 레이어를 숨긴다.

응답 필드는 `format`, `schemaVersion`, `reviewId`, `requestSha256`, 요청과 같은 차트 참조와 `rulesVersion`, `markers[]`다. 마커의 `kind`는 규칙 사전의 식별자, `severity`는 `info|review`다. `evidence`는 규칙별 필드 스키마를 따른다. 입력·결과는 각각 1 MiB, 결과 마커는 500개를 초기 한도로 둔다.

결과 예시의 해시는 설명용 형식 값이다. 실제 가져오기는 로컬 요청 해시와 일치해야 한다.

```json
{
  "format": "wat-review-result",
  "schemaVersion": 1,
  "reviewId": "rev-001",
  "requestSha256": "0000000000000000000000000000000000000000000000000000000000000000",
  "chartRef": {"releaseId":"demo-v1","chartId":"SYN-001","tf":"daily"},
  "rulesVersion": "review-v1",
  "markers": [
    {
      "markerId": "m1",
      "tradeId": "t1",
      "sessionDate": "2020-06-24",
      "knownAt": "2020-06-24T20:00:00Z",
      "price": "110.00",
      "kind": "extended-entry",
      "severity": "review",
      "evidence": {"ma10w":"100.00","ma10wSessionDate":"2020-06-19","distancePct":"10.00","limitPct":"8.00"},
      "text": "계획의 이격 상한을 2.00%p 초과했다."
    }
  ]
}
```

서로 다른 버전·다른 거래 ID·범위 밖 봉·중복 마커 ID·허용 범위를 넘는 파일은 적용 전에 검사한다. JSON의 글은 텍스트로만 표시한다. 결과는 미리보기에서 항목별로 채택·폐기할 수 있으며 사설 차트 결과는 일회용 참조가 로컬에 매핑된 경우에만 적용한다. 앱이 계산할 수 있는 산식은 재검산하고 해설과 구분해 표시한다.

## 출시와 검증

- **Phase 1**은 공개 manifest·두 발견 파일·정적 API·스키마·딥링크를 같은 릴리스로 검증한다. JSON/CSV 예제와 실데이터를 파싱해 행·값·결측·단위·봉 ID와 도메인 일치를 확인한다. 예제 링크, 경계 봉, 지원하지 않는 일봉, 철회된 릴리스, 미래 가리기를 검증한다.
- **Phase 2**는 `window.WAT`, 복기 파일 왕복과 지원 브라우저의 WebMCP를 검증한다. 미지원 브라우저에서 UI 동등성, 에이전트 중지, 중복 요청, 상태 전환 중 취소, 손상된 복기, 권한 거부를 확인한다. 네트워크 및 도구 결과를 검사해 개인 데이터가 앱 밖으로 전송되지 않는지 확인한다.
- **Phase 3–4**는 브릿지·책 리더가 같은 차트 참조 규격으로 작동하도록 검증한다. 계좌와 라이선스가 제한된 책 데이터는 공개 API와 에이전트 공개 도구 범위에서 제외한다. [실행 로드맵](04-phase1-to-4-roadmap.md)
