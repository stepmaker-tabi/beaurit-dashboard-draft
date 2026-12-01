# 뷰릿 2027 매출 트래킹 대시보드 — Vercel 배포 패키지

claude.ai 대시보드와 같은 화면(9개 탭·필터·인사이트·소재 미리보기)을 정적 사이트 + Vercel Functions로 옮긴 버전입니다.

## 구성

```
beaurit-dashboard/
├─ public/              정적 파일 (배포 루트)
│  ├─ index.html        화면
│  ├─ js/runtime.js     대시보드 런타임 (claude.ai dash.* 대체)
│  ├─ js/*.js           계산·그리기 (claude.ai 버전과 동일 로직)
│  ├─ data/*.csv        데이터 (2027 샘플 + 2026 월 실적 + 목표 스냅샷)
│  └─ media/            광고 소재 샘플 (SAMPLE 그래픽)
├─ api/targets.js       구글 시트 '목표' 탭 CSV 프록시
├─ middleware.js        전체 경로 Basic Auth
├─ vercel.json
└─ .env.example         환경변수 목록 (값 입력·커밋 금지)
```

## 배포 (10분)

1. 이 폴더를 GitHub 비공개 저장소에 올립니다.
2. Vercel → Add New Project → 저장소 선택. Framework Preset은 **Other**, 빌드 설정은 그대로 둡니다.
3. Settings → Environment Variables에 아래 값을 등록합니다.

| 변수 | 필수 | 내용 |
|---|---|---|
| `DASH_USER` | 필수 | 접속 ID |
| `DASH_PASSWORD` | 필수 | 접속 비밀번호 (12자 이상 권장) |
| `TARGETS_CSV_URL` | 선택 | 목표 시트 웹 게시 CSV 링크 |

4. Deploy. `DASH_USER`/`DASH_PASSWORD`가 비어 있으면 사이트 전체가 503으로 잠깁니다.

CLI로 올릴 때:

```bash
npm i -g vercel
cd beaurit-dashboard
vercel            # 첫 연결
vercel env add DASH_USER
vercel env add DASH_PASSWORD
vercel --prod
```

## 목표 시트 연동

- **연동 안 함(기본)**: `public/data/targets.csv` 스냅샷(2026-11-30 시트 v2 기준)을 씁니다. 상단 상태에 `· 스냅샷`이 붙습니다.
- **실시간 연동**: 목표·전략 시트에서 `파일 > 공유 > 웹에 게시` → 시트 `목표`, 형식 `CSV` → 게시 링크를 `TARGETS_CSV_URL`에 넣습니다. 이후 `목표 업데이트` 버튼이 시트를 다시 읽습니다.
- ⚠️ 웹 게시 링크는 **링크를 아는 누구나** 볼 수 있습니다. 목표 탭에 클라이언트 매출 목표가 들어 있으므로 클라이언트 승인 후에만 게시하세요. 게시하지 않으려면 스냅샷 방식을 유지하고, 목표가 바뀔 때 CSV를 내려받아 `public/data/targets.csv`를 교체 후 재배포합니다.

## 데이터 교체

| 파일 | 출처(운영 기준) | 형식 |
|---|---|---|
| `sales.csv` | Cafe24 일 단위 태그별 집계 | date, rev_type, period, cust, channel, product, revenue, orders |
| `actual2026.csv` | 2026 월 실적 (실측) | month, revenue, orders, new_buyers, core_revenue |
| `ads.csv` | Meta·Google 소재 리포트 주간 | 머리글 유지 |
| `creatives.csv` | 소재 파일 경로 | media_url은 `media/파일명` 또는 이미지 URL |
| 그 외 | 퍼널·재구매·구독·선행 지표 | 현재 파일 머리글 유지 |

- 머리글(열 이름)은 바꾸지 마세요. 숫자는 쉼표 없이 입력합니다.
- 실데이터로 바꾸면 `index.html`의 `샘플 데이터` 배지(`#env-pill`)를 지웁니다.

## 보안·데이터 원칙

- 개인정보(이름·연락처·주소·회원 ID)가 담긴 원본은 넣지 않습니다. 일 단위 집계만 씁니다.
- `actual2026.csv`는 **클라이언트 실측 매출**입니다. 배포 전 클라이언트 승인을 받고, 접속 계정은 필요한 인원에게만 공유합니다.
- 추가 보호가 필요하면 Vercel Settings → Deployment Protection(Vercel Authentication)을 함께 켭니다.
- `robots.txt`와 `X-Robots-Tag`로 검색 노출을 막아 두었습니다.

## 로컬 확인

```bash
npx vercel dev     # http://localhost:3000 (환경변수는 .env.local)
```

`api/targets`가 응답하지 않으면 화면은 자동으로 스냅샷을 씁니다.
