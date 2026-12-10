import { applyBody, noteNoVisibleChange, undoAll } from './apply';
import { createAutoRichState, ensureRich, localFailed, noteRichFailed, richTruncated, showTruncated, watchUserViewClicks, type RichStatus } from './autorich';
import {
  attachComments,
  commentsBroken,
  commentsBrokenDetail,
  commentsReady,
  detachAllComments,
  onCommentHealthChange,
  prepareComments,
} from './comments';
import { isCommitRangeView, prRef } from './github-api';
import { t } from './i18n';
import { LocalRenderer, hideGitHubNotice, loadSources, noteLocal } from './local-render';
import { installNavKeys } from './nav';
import { fileKey, isPrChangesPage } from './page';
import { problemsFor, structureProblem, type FileResult } from './problems';
import { browserOf, showProblemToast } from './report';
import { TruncationCheck, mayBeTruncated, noteTruncated } from './truncated';
import { LOCAL_ATTR, fileElements, fileOf, filePath, isMarkdownPath, isSignedIn, pageStructure, pageVariant, proseBody, viewButton } from './selectors';

const LOG = '[github-md-diff]';
/** 이 상태의 파일이 있으면 화면 변화가 없어도 1초 뒤 다시 본다(시간 판정) */
const RETRY: ReadonlySet<RichStatus> = new Set<RichStatus>(['clicked', 'waiting', 'pending', 'queued', 'local']);
const state = createAutoRichState();
/** GitHub가 렌더링을 못 만든 md 파일을 엔진으로 그린다(docs/local-render) — 다 그리면 다시 훑는다 */
const localRenderer = new LocalRenderer(() => {
  settled = new WeakMap();
  schedule();
});
/** GitHub가 앞 512 KB만 렌더링한 md 파일을 알아본다(src/truncated.ts) — 알아보면 다시 훑는다 */
const truncation = new TruncationCheck(
  () => {
    settled = new WeakMap();
    schedule();
  },
  (pr, path) => loadSources(pr, path).then((s) => [s.oldText, s.newText]),
);
const problems = new Map<string, string>(); // 파일 키 → 문제 문구
const problemDetails = new Set<string>(); // 문제 보고용 진단(영어)
const warned = new Set<string>();
let enabled = true;
let scheduled = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let lastReport = '';
/**
 * 화면에 파일이 있는데 하나도 못 읽는 상태가 이만큼 이어지면 알린다 — GitHub가 파일을 그리는 중일 수 있어 바로는 아니다.
 * 1.5.0은 GitHub가 클래스 이름 형식을 바꾸자(2026-10-14) 아무 말 없이 멈췄다
 */
const STRUCTURE_GRACE_MS = 5000;
let structureSince: { url: string; at: number } | null = null;
let structureTimer: ReturnType<typeof setTimeout> | undefined;

const keyOf = (file: HTMLElement): string => fileKey(location.href, file.id);
/** GitHub가 앞 512 KB만 렌더링한 것으로 확인한 파일 키 */
const truncatedKeys = new Set<string>();

/**
 * 마지막으로 적용한 뒤 안이 바뀌지 않은 렌더링 본문 — 다시 적용하지 않는다. 렌더링을 기다리는 파일이 있으면 1초마다 훑으므로,
 * md 수백 개 PR에서 본문마다 접기·표 합치기를 다시 돌리지 않게 한다. 본문 안이 바뀌면(GitHub·확장 모두) 지운다
 */
let applied = new WeakSet<Element>();

/**
 * 파일마다 마지막 결과 — 시간이 지나도 바뀌지 않는 상태면 파일 안이 바뀌기 전까지 다시 보지 않는다(md가 아니면 null).
 * md 334개 PR에서 훑을 때마다 모든 파일의 이름·버튼·뼈대를 다시 찾느라 25초에 확장 CPU 1.2초를 쓰던 것
 */
let settled = new WeakMap<Element, FileResult | null>();
/** 시간이 지나도 저절로 바뀌지 않는 상태 — 누른 뒤 기다림·버튼 기다림·차례 기다림은 1초마다 다시 본다 */
const STEADY: ReadonlySet<RichStatus> = new Set<RichStatus>([
  'rich', 'idle', 'lazy', 'notice', 'user-source', 'fallback', 'has-threads', 'no-button', 'timeout',
]);
/** 파일 요소 → 경로(같은 요소면 같은 파일이다 — 아이디가 바뀌면 다시 읽는다) */
const paths = new WeakMap<Element, { id: string; path: string }>();

function pathOf(file: HTMLElement): string | null {
  const known = paths.get(file);
  if (known && known.id === file.id) return known.path;
  const path = filePath(file);
  if (path) paths.set(file, { id: file.id, path });
  return path;
}

/** 확장이 다시 처음부터 보게 한다(켜기·코멘트 준비가 바뀜) */
function forgetAll(): void {
  applied = new WeakSet();
  settled = new WeakMap();
}

function onMutations(records: MutationRecord[]): void {
  // PR 변경 화면이 아니면 훑기만 맡긴다(확장은 github.com 모든 페이지에 들어간다)
  if (!enabled || !isPrChangesPage(location.href)) {
    schedule();
    return;
  }
  let rendered = false;
  for (const r of records) {
    const el = r.target instanceof Element ? r.target : r.target.parentElement;
    if (!el) continue;
    const body = el.closest('.markdown-body');
    if (body) applied.delete(body);
    const file = fileOf(el);
    if (file) settled.delete(file);
    // GitHub는 .prose-diff 묶음을 먼저 두고 안에 본문을 넣기도 한다 — 묶음 안에 무언가 들어와도 바로
    if (!rendered && r.addedNodes.length > 0) {
      rendered = el.closest(PROSE) !== null || [...r.addedNodes].some((n) => n instanceof Element && (n.matches(PROSE) || n.querySelector(PROSE) !== null));
    }
  }
  // GitHub가 렌더링 본문을 막 그렸으면 기다리지 않는다 — 접히기 전 문서 전체가 한두 프레임 보이지 않게
  schedule(rendered);
}

/** GitHub의 렌더링 diff 묶음 */
const PROSE = '.prose-diff';

function warnOnce(key: string, ...args: unknown[]): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(LOG, ...args);
}

/** 문제 목록이 바뀌었을 때(또는 force) 배지용 상태를 보낸다 */
function report(force = false): void {
  const list = [...new Set(problems.values())];
  const json = JSON.stringify(list);
  if (!force && json === lastReport) return;
  lastReport = json;
  chrome.runtime.sendMessage({ type: 'status', problems: list }).catch(() => {});
}

/**
 * md 파일 하나 처리 — 렌더링 보기로 맞추고, 렌더링이 있으면 접기·표 합치기를 적용한다. md가 아니면 null.
 * `comments`(로그인했고 이 PR의 코멘트 요청이 정상)일 때만 코멘트를 붙이고, 스레드가 있는 파일도 렌더링으로 연다.
 * GitHub가 렌더링을 못 만든 파일은 `signedIn`(새 화면)이고 PR 전체를 보는 화면이면 엔진으로 그린다.
 */
function processFile(file: HTMLElement, comments: boolean, signedIn: boolean): FileResult | null {
  const path = pathOf(file);
  if (!path || !isMarkdownPath(path)) return null;
  const key = keyOf(file);
  const pr = signedIn && !isCommitRangeView(location.href) ? prRef(location.href) : null;
  let status = ensureRich(file, key, state, Date.now(), comments, pr !== null);
  // GitHub 렌더링이 원문 앞 512 KB에서 잘렸으면 숨기고 엔진으로 전체를 그린다 — 큰 문서만 원문을 받아 본다
  if (status === 'rich' && pr) {
    const github = proseBody(file);
    if (github && !github.closest(`[${LOCAL_ATTR}]`) && (truncatedKeys.has(key) || mayBeTruncated(github)) && truncation.state(key, pr, path) === 'truncated') {
      truncatedKeys.add(key);
      status = richTruncated(file, key, state);
    }
  }
  // 화면 근처 파일만 그린다 — 엔진이 화면을 붙잡는 동안 보이지 않는 곳의 파일로 멈추지 않게. 멀리 있으면 스크롤해 올 때(1초마다 다시 본다)
  if (status === 'local' && pr && (!viewObserver || nearView.has(file))) {
    const step = localRenderer.step(file, key, pr, path);
    if (step === 'failed') {
      showTruncated(file); // 잘린 GitHub 렌더링이라도 원문 보기로 못 가면 그것을 보여 준다(안내와 함께)
      status = localFailed(file, key, state);
    }
    else if (step === 'ready') status = ensureRich(file, key, state, Date.now(), comments, true);
  }
  const showSource = () => viewButton(file, 'source')?.click();
  noteRichFailed(file, status === 'fallback', () => viewButton(file, 'rich')?.click(), state.localFailed.has(key));
  const body = status === 'rich' ? proseBody(file) : null;
  const local = body?.closest(`[${LOCAL_ATTR}]`) != null;
  if (local) hideGitHubNotice(file); // React가 상자를 다시 그려 실패 안내가 다시 나왔을 수 있다
  noteLocal(file, status === 'local' ? 'rendering' : local ? 'rendered' : null, showSource, truncatedKeys.has(key));
  if (body) {
    if (!applied.has(body)) {
      const r = applyBody(body);
      if (r.errors.length) warnOnce(key, path, r.errors);
      try {
        // 잘린 GitHub 렌더링을 그대로 보여 주는 경우(엔진으로도 못 그림) — "변경 없음"이 아니라 잘렸다고 말한다
        if (!local && truncatedKeys.has(key)) noteTruncated(body, showSource);
        else noteNoVisibleChange(body, showSource);
      } catch (e) {
        warnOnce(`${key}:no-change`, path, e);
      }
      applied.add(body);
    }
    if (comments) {
      try {
        attachComments(file, body, path, state.hadThreads.has(key));
      } catch (e) {
        warnOnce(`${key}:comments`, path, e);
      }
    }
  }
  return { key, status };
}

/**
 * 화면 근처(위아래 한 화면 안)의 파일 — 렌더링 요청을 나눠 보내므로 보고 있는 곳이 먼저 바뀌게 한다.
 * 위치를 훑을 때마다 직접 읽으면 큰 PR에서 레이아웃을 매번 다시 계산해 화면이 멈춘다(md 334개 PR에서 0.6~1초) — 관찰자에게 맡긴다
 */
const nearView = new WeakSet<Element>();
const watchedFiles = new WeakSet<Element>();
const viewObserver =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) nearView.add(e.target);
            else nearView.delete(e.target);
          }
        },
        { rootMargin: '100% 0px' },
      );

function byViewport(files: HTMLElement[]): HTMLElement[] {
  if (!viewObserver) return files;
  for (const f of files) {
    if (watchedFiles.has(f)) continue;
    watchedFiles.add(f);
    viewObserver.observe(f);
  }
  return [...files.filter((f) => nearView.has(f)), ...files.filter((f) => !nearView.has(f))];
}

function scan(): void {
  scheduled = false;
  lastScan = performance.now();
  if (!enabled || !isPrChangesPage(location.href)) {
    structureSince = null;
    if (problems.size) {
      problems.clear();
      problemDetails.clear();
      report();
    }
    showProblemToast(document, null);
    return;
  }
  // 코멘트는 로그인했을 때만 — PR 데이터를 먼저 한 번 읽어 GitHub 요청이 그대로인지 본다
  const signedIn = isSignedIn(document);
  let comments = false;
  try {
    if (signedIn) prepareComments(location.href);
    comments = signedIn && commentsReady(location.href);
  } catch (e) {
    warnOnce('comments', e); // 코멘트 준비가 실패해도 접기·표 합치기는 그대로
  }
  const results: FileResult[] = [];
  const files = fileElements(document);
  for (const file of byViewport(files)) {
    if (settled.has(file)) {
      const r = settled.get(file);
      if (r) results.push(r);
      continue;
    }
    try {
      const r = processFile(file, comments, signedIn);
      if (r) results.push(r);
      if (!r || STEADY.has(r.status)) settled.set(file, r);
    } catch (e) {
      warnOnce(keyOf(file), e);
    }
  }
  // 지금 화면의 파일로만 다시 만든다 — 다른 PR로 옮겨 가면 지난 문제는 사라진다
  problems.clear();
  problemDetails.clear();
  for (const [key, problem] of problemsFor(results)) {
    problems.set(key, t(problem));
    problemDetails.add(problem);
    warnOnce(`${key}:${problem}`, problem);
  }
  // md 파일을 하나라도 처리했으면 화면을 읽고 있는 것이다 — 아니면 파일·이름을 아예 못 찾는지 센다
  const structure = results.length > 0 ? null : pageStructure(document, files, pathOf);
  const broken = structure && structureProblem(structure);
  if (!broken) structureSince = null;
  else {
    if (structureSince?.url !== location.href) structureSince = { url: location.href, at: Date.now() };
    const waited = Date.now() - structureSince.at;
    if (waited >= STRUCTURE_GRACE_MS) {
      problems.set('page', t(broken));
      problemDetails.add(`${broken} — files ${structure.files}, named ${structure.named}, loading ${structure.loading}, links ${structure.links}`);
    } else {
      clearTimeout(structureTimer);
      structureTimer = setTimeout(schedule, STRUCTURE_GRACE_MS - waited + 50);
    }
  }
  if (signedIn && results.length > 0 && commentsBroken(location.href)) {
    problems.set('comments', t('problemComments'));
    problemDetails.add(`problemComments — ${commentsBrokenDetail(location.href)}`);
  }
  report();
  // 툴바 "!"와 함께, 페이지 구석에 이유와 "GitHub에 알리기" 링크
  showProblemToast(
    document,
    problems.size
      ? {
          version: chrome.runtime.getManifest().version,
          reasons: [...new Set(problems.values())],
          details: [...problemDetails],
          page: pageVariant(document),
          browser: browserOf(navigator.userAgent),
          date: new Date().toISOString().slice(0, 10),
        }
      : null,
  );
  clearTimeout(retryTimer);
  if (results.some((r) => RETRY.has(r.status))) retryTimer = setTimeout(schedule, 1000);
}

/**
 * 훑기는 다음 화면 그리기 직전에 — 단 지난 훑기에서 SCAN_GAP_MS가 안 지났으면 그만큼 미룬다.
 * GitHub가 큰 PR을 그리는 동안에는 DOM이 쉬지 않고 바뀌어 프레임마다 모든 파일을 훑게 된다
 */
const SCAN_GAP_MS = 120;
let lastScan = -Infinity;

let gapTimer: ReturnType<typeof setTimeout> | undefined;

function schedule(urgent = false): void {
  if (scheduled && !(urgent && gapTimer)) return;
  scheduled = true;
  clearTimeout(gapTimer);
  gapTimer = undefined;
  const wait = urgent ? 0 : lastScan + SCAN_GAP_MS - performance.now();
  if (wait > 0) {
    gapTimer = setTimeout(() => {
      gapTimer = undefined;
      requestAnimationFrame(scan);
    }, wait);
  } else requestAnimationFrame(scan);
}

async function start(): Promise<void> {
  const stored = await chrome.storage.local.get({ enabled: true });
  enabled = stored.enabled !== false;
  watchUserViewClicks(document, state, keyOf);
  installNavKeys(document, () => enabled && isPrChangesPage(location.href));
  // PR 데이터를 읽고 나면 스레드가 있는 파일을 렌더링으로 열거나 "!"를 띄운다 — 결과를 기억해 둔 파일도 다시 본다
  onCommentHealthChange(() => {
    settled = new WeakMap();
    schedule();
  });
  new MutationObserver(onMutations).observe(document.documentElement, { childList: true, subtree: true });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !('enabled' in changes)) return;
    enabled = changes.enabled.newValue !== false;
    if (!enabled) {
      detachAllComments();
      undoAll(document);
      forgetAll(); // 다시 켜면 모두 다시 적용한다
      problems.clear();
    }
    report(true);
    schedule();
  });
  report(true);
  schedule();
}

void start();
