# 로드맵 — 어디까지 왔고 다음은 무엇인가

> 최종 확인 2026-12-11 · [README](README.md) · 조사·테스트 기록: [README · Research and test reports](README.md#research-and-test-reports) · 다음 제출 노트: [UNRELEASED](docs/releases/UNRELEASED.md)
>
> **English summary** — 1.7.1 (published on the Chrome Web Store and npm 2026-12-11, tag `v1.7.1`) fixes large Markdown files that looked unchanged: GitHub renders only the first 512 KB of each side, so the extension now renders the whole file in the browser (#64). 1.7.0 (2026-10-23) is on npm (`markdown-diff-cat@1.7.0`) and GitHub Releases (tag `v1.7.0`, Latest): the local review CLI's pull request mode, `review --pr`. The Chrome extension did not change, so the Chrome Web Store stays on 1.6.0 (published 2026-10-22): Markdown files GitHub cannot render are rendered in the browser. 1.5.1 (2026-10-14) works again on the signed-in "Files changed" page after GitHub renamed its CSS module classes on 2026-10-14: it finds files by their anchor id and page structure first, accepts both class formats, and warns when it cannot read any file. Next: make the canary actually run every day, then the local-use check. How to handle the next GitHub change: [docs/runbooks/github-ui-change.md](docs/runbooks/github-ui-change.md). Local review — the same rendered Markdown diff for local git changes, outside GitHub pull requests — is in progress: the M0 refactor (#47), the M1 rendering engine with its GitHub parity harness (#48), the M2 command-line tool `markdown-diff-cat` (worktree mode, #49) and the M3 Codex annotations (#50) are merged and released in 1.6.0, and M4 (pull request mode, `review --pr`: the same page for a GitHub pull request, comments go only to your pending review) is merged (#59) and released in 1.7.0 on npm and GitHub Releases (2026-10-23) — the store stays on 1.6.0; design, status and what is left: [docs/local-review](docs/local-review/README.md). The same engine now also renders, in the browser, Markdown files GitHub cannot render (its server returns 504): #52, falling back to the source diff with a reason (#51) when that fails too, released in 1.6.0; [docs/local-render](docs/local-render/README.md). This file is the place to pick up the work without any other context: read "Where things stand", then "Next", then "How to pick up".

새 세션이나 새 기여자가 이 문서 하나만 읽고 이어서 일할 수 있게 쓴다. 버전을 병합하거나 결정이 바뀌면 **지금 어디에 있나**와 **버전 연표**를 같은 PR에서 고친다.

## 지금 어디에 있나 (2026-12-10)

| | 상태 |
|---|---|
| 크롬 웹 스토어(공개) | **1.7.1** — 2026-12-11 API로 제출(`78ae3ec`, SHA-256 `282d5198…`)하고 같은 날 게시 확인(`pnpm release status`: PUBLISHED). 태그 [`v1.7.1`](https://github.com/drum-grammer/GITHUB-MD-DIFF/releases/tag/v1.7.1)·GitHub Release(확장 zip). 이전 게시는 1.6.0(2026-10-22) · npm [`markdown-diff-cat@1.7.1`](https://www.npmjs.com/package/markdown-diff-cat)(같은 날, 관리자 터미널) · Release에 CLI 파일 `markdown-diff-cat-1.7.1.mjs` |
| `main` | **1.7.1**(스토어 게시 2026-12-11 — `78ae3ec`, SHA-256 `282d5198…`, 태그 [`v1.7.1`](https://github.com/drum-grammer/GITHUB-MD-DIFF/releases/tag/v1.7.1)) — GitHub가 앞 512 KB만 렌더링한 큰 md가 "변경 없음"으로 보이던 것을 고쳤다: 원문 크기로 알아보고 브라우저에서 파일 전체를 그린다([#64](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/64), [docs/local-render §8](docs/local-render/README.md)). 로컬 리뷰 CLI PR 모드 보완(#63)도 함께. 확장 동작이 바뀌어 스토어에 낸다
| 1.7.0 | npm·GitHub Release만 — npm [`markdown-diff-cat@1.7.0`](https://www.npmjs.com/package/markdown-diff-cat)·태그 [`v1.7.0`](https://github.com/drum-grammer/GITHUB-MD-DIFF/releases/tag/v1.7.0)·GitHub Release **Latest**(확장 zip + CLI 파일 `markdown-diff-cat-1.7.0.mjs`) 게시(2026-10-23, 릴리스 커밋 `ba9eb18`, zip SHA-256 `dd07a048…`). 새 기능은 로컬 리뷰 CLI PR 모드(M4 #59)뿐 — 스토어는 1.6.0. 태그·Release는 `pnpm release finish`가 스토어 게시를 전제해 `gh release create`로 만들었다 |
| 로컬 리뷰 | **MVP 마일스톤 M0~M4 끝** — M4 PR 모드(`review --pr <번호\|URL>`, [#59](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/59))는 1.7.0으로 npm·Release 게시. GitHub PR을 같은 리뷰 페이지에서 보고, 기존 스레드·답글, 코멘트는 확인 상자를 거쳐 **내 보류 중 리뷰에만**(제출은 사람이 GitHub에서), 에이전트에게 보내기도 된다. M2 작업 트리 모드·M3 Codex 주석은 1.6.0으로 게시(Codex 실기 남음) · 설계·진행·남은 일: [docs/local-review](docs/local-review/README.md) |
| 큰 md — 1.6.0(게시) | GitHub가 렌더링 diff를 못 만든 md(서버 504 → "This rich diff is not supported")를 확장 안 엔진으로 브라우저에서 그린다 — **로컬 렌더링** [#52](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/52)(병합 `26c153c`). 그것도 못 하면 원문 diff와 까닭 한 줄 — [#51](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/51)(병합 `b369507`). 2026-10-22 계기가 된 비공개 PR의 두 문서(437 KB·224 KB)에서 504 뒤 1–2초 안에 그려지는 것을 확인. 설계·실측: [docs/local-render](docs/local-render/README.md). 다음 MINOR(1.6.0)에 들어간다 |
| 관리자 크롬 | 1.6.0 게시 뒤 스토어판으로 돌아간다(개발 빌드 끄기, 2026-10-22까지 `1.5.1 dev 9ed4073`으로 써 봄) — 다음 개발은 다시 `pnpm dev:chrome` |
| 주간 카나리 | 상시 켜 둔 맥의 예약이 아직 돌지 않는다(그 맥의 화면 로그인·알림 토큰 대기). 2026-10-14 손으로 돌림: 1.5.0 깨짐 3/7 → 1.5.1 정상 9/9. `pnpm canary:status`로 멈춤을 본다 |

## 다음 할 일 (순서대로)

1. **canary가 매일 실제로 돌게** — 상시 켠 맥의 화면 로그인 → 예약 확인. `pnpm canary:status`(2일 넘게 안 돌았거나 깨졌으면 종료 코드 1)를 정기 점검에 붙인다. 클래스 형식이 또 바뀌면 "클래스 이름 형식" 점검이 사용자보다 먼저 깨진다
2. **로컬 사용 점검 — 2026-10-16** — 1주 동안 쓰며 나온 불편·오류를 1.5.x로 고친다(PATCH)
3. ✅ **로컬 리뷰 — M4 PR 모드 1.7.0 내기**(2026-10-23 끝 — npm·Release 게시) — 다음: Claude Code·Codex 실기 점검표에 PR 모드 줄, [docs/local-review §6](docs/local-review/README.md#6-남은-일) "검토에서 미룬 작은 것" · [#59](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/59) 병합(2026-10-23, 공개 testbed 쓰기 E2E 통과). 1.7.0은 npm·Release만(스토어는 1.6.0, 관리자 결정): 버전 PR → main에서 `pnpm release check`(기록·zip SHA, 스토어 키 없이도 됨) → 노트 PR(`docs/releases/v1.7.0.md`, UNRELEASED 비우기) → 태그 `v1.7.0`·Release(`gh release create`, 스토어 zip — 스토어에는 내지 않았다고 노트에) → `node scripts/release-review.mjs check → attach` → npm은 관리자가 `publish`. M2·M3는 1.6.0으로 스토어·Release·npm `markdown-diff-cat`과 함께 냈다(2026-10-22). npm 게시는 사람이 자기 터미널에서(`node scripts/release-review.mjs publish`) — npm 계정 2단계 인증이 켜져 있어야 하고, 새 패키지는 202 접수 뒤 몇 분(1.6.0은 약 7분) 처리하는 동안 `0.0.0-stage` 자리표시만 보인다. 범위: [docs/local-review §6](docs/local-review/README.md#6-남은-일)
4. **쓰지 않은 1.1.1 초안 Release 정리** — 1.1.1은 스토어에 내지 않았다(내용은 1.5.0에 포함). 초안을 지울지는 관리자가 정한다
5. **개선 후보**(수요·여유에 따라, 위에서부터)

   | 후보 | 왜·근거 | 무게 |
   |---|---|---|
   | 큰 PR 가상화 모드 E2E | GitHub가 화면 밖 파일을 내리는 모드(`virtualizeDiffEntries`)를 아직 E2E로 안 본다 · [비슷한 확장 비교](docs/reports/competitors.md) 제안 5 | 작다 |
   | 남의 코멘트에 편집·삭제가 안 보이는지 | 테스트 저장소는 계정 하나라 모든 코멘트가 내 것 — 두 번째 테스트 계정이 필요 · [1.3.0 보고서 §7](docs/reports/v1.3.0-testing.md#7-다음에) | 작다 |
   | 올린 뒤 GitHub 원문 보기·"Review changes" 개수 즉시 반영 | 지금은 새로고침해야 GitHub 쪽에 보인다. GitHub 내부 상태(React)를 건드려야 해서 깨지기 쉽다 | 중간 |
   | 언어 설정(영어·한국어) | 1.5.0부터 GitHub 화면에 맞춰 영어로 통일했다(2026-10-11 관리자 결정). 한국어 문구(`_locales/ko`)는 그대로 있으니, 팝업이나 옵션 페이지에 언어 고르기를 두고 `src/i18n.ts`가 고른 파일을 읽게 한다 | 작다 |
   | AI 기능·지속 가능성 검토안 | [docs/proposals/2026-10-12-ai-next.ko.md](docs/proposals/2026-10-12-ai-next.ko.md) — 규칙 기반 문서 렌즈(1.6)·봇 코멘트 배지(1.7)·에이전트에게 넘기기(1.8) 후보, 확장 안 LLM·BYOK·기능 잠금은 버림 | 문서 |
   | 코멘트 파일 첨부 | GitHub 내부 업로드 요청이 필요하다(#31에서 뺐다) | 중간 |
   | 커밋·compare 화면 | 지금은 PR "Files changed"만 | 중간 |
   | 좌우 비교 보기 | Mihiraki·Bitbucket Rich Diffs가 한다. GitHub 렌더링을 버려야 해서 지금의 강점과 부딪친다 | 크다 |
   | Bitbucket·Azure DevOps | 수요 확인 전 | 크다 |

6. **늘 하는 일**
   - 주 1회 `pnpm canary`(상시 켜 둔 맥) — 깨지면 `canary` 라벨 이슈가 열린다(`.github/workflows/canary-report.yml`)
   - GitHub 화면이 바뀌면 PATCH. 가정은 `src/selectors.ts`(화면 껍데기)·`src/prose-markup.ts`(렌더링 diff 본문 표기 — selectors.ts가 다시 내보냄)·`src/github-api.ts`(요청)에만 있고, 시험·스크립트도 `GITHUB_CSS`로 같은 가정을 쓴다. 알아채기·고치기·내보내기 순서는 [runbook](docs/runbooks/github-ui-change.md)
   - `pnpm canary:status` — 점검이 멈춘 것도 알아야 한다(2026-10-11~14 예약이 한 번도 돌지 않았다)

## 버전 연표

| 버전 | 날짜 | 무엇 | PR | 상태 | 기록 |
|---|---|---|---|---|---|
| 0.1 | 2026-10-06 | PR 마크다운을 바뀐 부분만 렌더링 | #1–#2 | 개발자 모드(태그 없음) | |
| 1.0.0 | 2026-10-07 | 자동 렌더링 · 바뀌지 않은 구간 접기 · 표는 바뀐 행만 · 로그아웃 옛 화면 · 아이콘 | #3–#10 | **스토어 게시**(2026-10-08) | [Release](https://github.com/drum-grammer/GITHUB-MD-DIFF/releases/tag/v1.0.0) |
| 1.1.0 | 2026-10-07 | 렌더링 보기에서 바로 코멘트(+, 범위, 스레드·답글·해결) | #11–#21 | 심사 제출 후 취소([#22](https://github.com/drum-grammer/GITHUB-MD-DIFF/issues/22) 오탐) | |
| 1.1.1 | 2026-10-08 | #22 수정 · 공개 PR 300개 탐험으로 11건 · 확장 CPU −81% · 각주 · 테스트 저장소 하네스 · `dev:chrome`·`release` | #23–#28 | 내지 않음(다음 제출에 포함) | [노트](docs/releases/v1.1.1.md) · [검증](docs/reports/v1.1.1-verification.md) · [테스트 저장소](docs/reports/v1.1.1-testbed.md) |
| 1.2.0 | 2026-10-09 | 변경 탐색 — 파일 툴바 요약, `]` `[` `}` `{` 이동 | [#29](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/29) | `main` | |
| 1.3.0 | 2026-10-09 | 파일 전체 코멘트 · 내 코멘트 편집·삭제 · 미리보기 · 테스트 저장소 v2(화면 모양 5가지) · 검증 등급 | [#30](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/30) | `main` | [테스트](docs/reports/v1.3.0-testing.md) |
| 1.4.0 | 2026-10-11 | 코멘트 상자를 GitHub 상자 모양으로(아바타·`R13` 머리글·서식 도구 막대·빈 글이면 버튼 끔) · 제안(suggestion) 버튼 · 목록 종류 바꾸기 | [#31](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/31) | `main` | [테스트](docs/reports/v1.4.0-testing.md) |
| 1.5.0 | 2026-10-11 | 답글 상자에도 제안 버튼(GitHub 답글 상자와 같게) · 확장 문구를 영어로 통일(크롬 언어와 상관없이) | [#33](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/33) | 스토어 게시(2026-10-14) — 같은 날 GitHub 변경으로 로그인 화면에서 멈춤, 1.5.1로 대체 · Release는 pre-release | |
| 1.5.1 | 2026-10-14 | GitHub 클래스 이름 새 형식(`diff__해시`) 대응 — 파일 앵커 id·구조 우선, 두 형식 모두 · 파일을 못 읽으면 경고 · 시험·canary·스크립트 공통 선택자 · canary 형식 점검·`canary:status` | [#44](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/44) | **스토어 게시**(2026-10-14) · [Release](https://github.com/drum-grammer/GITHUB-MD-DIFF/releases/tag/v1.5.1) Latest | [보고서](docs/reports/v1.5.1-github-class-names.md) · [runbook](docs/runbooks/github-ui-change.md) |
| 1.7.1 | 2026-12-10 | GitHub가 원문 앞 512 KB만 렌더링한 큰 md를 브라우저에서 전체 렌더링(전에는 "변경 없음"으로 보임) · 엔진 한도 200만 자 · 로컬 리뷰 PR 모드 보완(#63) | [#64](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/64) | **스토어 게시**(2026-12-11) · [Release](https://github.com/drum-grammer/GITHUB-MD-DIFF/releases/tag/v1.7.1) | [설계 §8](docs/local-render/README.md) |
| 1.7.0 | 2026-10-23 | 로컬 리뷰 CLI PR 모드 `review --pr`(GitHub PR을 같은 페이지에서, 코멘트는 확인 뒤 내 보류 중 리뷰에만) · 크롬 확장 동작은 1.6.0과 같다 | [#59](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/59)–[#61](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/61) | **npm·Release 게시**(2026-10-23) · [Release](https://github.com/drum-grammer/GITHUB-MD-DIFF/releases/tag/v1.7.0) Latest · [npm](https://www.npmjs.com/package/markdown-diff-cat) · 스토어는 내지 않음 | [로컬 리뷰](docs/local-review/README.md) |
| 1.6.0 | 2026-10-22 | GitHub가 렌더링을 못 만든 md(서버 504)를 브라우저에서 엔진으로 렌더링 · 그것도 못 하면 원문 diff와 까닭 한 줄 · 로컬 리뷰 CLI `markdown-diff-cat`(작업 트리 모드·Codex 주석) | [#47](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/47)–[#53](https://github.com/drum-grammer/GITHUB-MD-DIFF/pull/53) | **스토어 게시**(2026-10-22) · [Release](https://github.com/drum-grammer/GITHUB-MD-DIFF/releases/tag/v1.6.0) Latest · [npm](https://www.npmjs.com/package/markdown-diff-cat) | [설계](docs/local-render/README.md) · [노트](docs/releases/v1.6.0.md) |

버전 규칙은 [store/README · Versioning](store/README.md#versioning) — PATCH는 버그·GitHub 화면 따라가기, MINOR는 새 기능(권한 추가 없음), MAJOR는 권한·사이트 추가나 동작 변경.

## 이어받는 법

1. **받기** — `git clone` 후 `pnpm install`(pnpm 12, Node 22.18 이상)
2. **상태 보기** — 이 문서 → `gh pr list`(열린 PR) → [UNRELEASED](docs/releases/UNRELEASED.md)(아직 스토어에 없는 변경)
3. **검증** — 개발 중 `pnpm verify quick`(약 45초) · PR 병합 전 `pnpm verify pr`(약 6분) · 검토 신청 전 `pnpm verify release`(약 16–18분). `pr`·`release`는 `gh` 로그인과 테스트 프로필(`pnpm e2e:login`)이 필요하고 공개 테스트 저장소에 실제로 코멘트를 쓴다. [README · Verification tiers](README.md#verification-tiers) · [testbed/README.md](testbed/README.md)
4. **써 보기** — `pnpm dev:chrome`. 처음 한 번만 `chrome://extensions`에서 고정 폴더를 압축해제 로드하고, 그 뒤로는 GitHub 탭 새로고침 한 번이면 새 빌드로 바뀐다. [README · Install](README.md#install)
5. **새 버전을 낼 때 같은 PR에 넣을 것**
   - `static/manifest.json`·`package.json`의 `version`
   - README 기능 목록(영어·한국어 둘 다)
   - [UNRELEASED](docs/releases/UNRELEASED.md)에 사람이 읽을 변경 몇 줄
   - 테스트가 큰 버전은 보고서 `docs/reports/vX.Y.Z-testing.md`(한국어 본문 + 맨 위 영어 요약)
   - 이 문서의 **지금 어디에 있나**·**버전 연표**
6. **지킬 것**
   - 공개 저장소다. 비공개 저장소의 내용·회사·개인 정보를 코드·문서·이슈·PR에 넣지 않는다. 탐험(`pnpm explore`)은 공개 저장소만 연다
   - 고정 자료(테스트 픽스처)는 공개 저장소에서 가져오거나 손으로 만든다 — 첫 줄에 출처(`test/fixtures.test.ts`가 확인)
   - 스토어 대시보드는 사람이 입력한다. 스토어 제출·태그·GitHub Release는 관리자 확인 뒤
   - 권한(`storage` + `https://github.com/*`)을 늘리면 MAJOR다

## 조사·테스트 기록

- 요약과 보고서 목록: [README · Research and test reports](README.md#research-and-test-reports)
- 관리자용 요약 페이지(비공개 링크 — 관리자만 열린다): [Markdown Diff Cat 조사·테스트 모음](https://claude.ai/artifact/X8tNysv7MhgaKZocWzaPNx) · [1.1.1 검증 보고서](https://claude.ai/artifact/9dxHzJFADpAqSk6U4HMjT3)
