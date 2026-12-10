import { noticeBox } from './comment-ui';
import { syncFileToolbar } from './controls';
import { foldUnchanged } from './fold';
import { t } from './i18n';
import { HIDDEN_CLASS, LOCAL_ATTR, MDF_ATTR, PIN_ATTR, TRUNCATED_ATTR, UNCOLLAPSED_ATTR, setHidden, tablePairs } from './prose-markup';
import { mergeTablePair } from './table-render';

export interface ApplyResult {
  folds: number;
  tables: number;
  errors: unknown[];
}

/**
 * 엔진의 "원문만 바뀜" 막대 — 누르면 원문 줄 diff를 펼친다(엔진 스펙 §4-2 7). 로컬 리뷰 페이지와 확장의 로컬 렌더링이 같이 쓴다.
 * 페이지 CSP 때문에 인라인 처리기 없이 여기서 단다. GitHub rich diff에는 없는 표기라 GitHub 본문에서는 아무 일도 하지 않는다
 */
export function wireSourceToggles(body: HTMLElement): void {
  for (const b of body.querySelectorAll<HTMLButtonElement>('.mdc-source-only-toggle')) {
    if (b.dataset.mdcWired) continue;
    b.dataset.mdcWired = '1';
    b.addEventListener('click', () => {
      const pre = b.parentElement?.querySelector<HTMLElement>('.mdc-source-diff');
      if (!pre) return;
      const open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(open));
      pre.hidden = !open;
    });
  }
}

/** 렌더링 diff 본문 하나에 표 합치기·접기·파일 툴바(펼치기·요약·이동)를 적용한다. 여러 번 불러도 결과가 같다 */
export function applyBody(body: HTMLElement): ApplyResult {
  const result: ApplyResult = { folds: 0, tables: 0, errors: [] };
  wireSourceToggles(body);
  for (const pair of tablePairs(body)) {
    try {
      if (mergeTablePair(pair)) result.tables++;
    } catch (e) {
      result.errors.push(e);
    }
  }
  try {
    result.folds = foldUnchanged(body);
  } catch (e) {
    result.errors.push(e);
  }
  try {
    syncFileToolbar(body);
  } catch (e) {
    result.errors.push(e);
  }
  return result;
}

const NO_CHANGE = 'no-change';
/** GitHub 렌더링 diff의 바뀐 곳 표시 */
const CHANGE_MARK = 'ins, del, .changed, .added, .removed, .moved, .vicinity';

/**
 * 렌더링 결과에 바뀐 곳 표시가 하나도 없으면(문법·링크 주소처럼 화면에 드러나지 않는 변경) 맨 위에 안내와 원문 보기 버튼을 둔다.
 * 그대로 두면 전부 "변경 없음"으로 접혀 무엇이 바뀌었는지 알 수 없다. 표시가 생기면 걷는다
 */
/** 바뀐 곳 표시가 있다고 확인한 본문 — 표시는 사라지지 않으므로 다시 훑지 않는다(GitHub가 다시 그리면 새 본문이다) */
const marked = new WeakSet<Element>();

export function noteNoVisibleChange(body: HTMLElement, showSource: () => void): boolean {
  if (marked.has(body)) return false;
  const old = body.querySelector(`:scope > [${MDF_ATTR}="${NO_CHANGE}"]`);
  if ([...body.querySelectorAll(CHANGE_MARK)].some((el) => !el.closest(`[${MDF_ATTR}]`))) {
    marked.add(body);
    old?.remove();
    return false;
  }
  if (old) return true;
  const box = noticeBox(body.ownerDocument, t('noVisibleChange'), t('showSource'), showSource);
  box.setAttribute(MDF_ATTR, NO_CHANGE);
  body.prepend(box);
  return true;
}

/** 확장이 만든 것을 모두 걷어내 원래 화면으로 돌린다(렌더링/원문 선택은 그대로) */
export function undoAll(root: ParentNode): void {
  for (const el of root.querySelectorAll(`[${MDF_ATTR}], [${LOCAL_ATTR}]`)) el.remove();
  for (const el of root.querySelectorAll(`.${HIDDEN_CLASS}`)) setHidden(el, false);
  for (const el of root.querySelectorAll(`[${TRUNCATED_ATTR}]`)) el.removeAttribute(TRUNCATED_ATTR); // 숨긴 잘린 GitHub 렌더링(위에서 보이게 했다)
  for (const el of root.querySelectorAll(`[${UNCOLLAPSED_ATTR}]`)) {
    el.classList.add('collapsed');
    el.removeAttribute(UNCOLLAPSED_ATTR);
  }
  for (const el of root.querySelectorAll(`[${PIN_ATTR}]`)) el.removeAttribute(PIN_ATTR);
  for (const el of root.querySelectorAll('.mdf-selected')) el.classList.remove('mdf-selected');
}
