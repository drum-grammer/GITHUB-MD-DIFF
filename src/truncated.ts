/**
 * 잘린 GitHub 렌더링 알아보기 — GitHub rich diff는 옛·새 원문을 각각 앞 512,000바이트까지만 렌더링하고, 그 뒤는 안내 없이 버린다.
 * 바뀐 곳이 그 뒤에만 있으면 렌더링에 바뀐 표시가 하나도 없어 "변경 없음"으로 보였다(2026-12-10, 약 1 MB 설계 문서의 5,186번째 줄 —
 * 렌더링이 정확히 512,000바이트째, 한글 글자 가운데서 끊겨 U+FFFD로 끝났다). 원문 크기로 알아보고 엔진으로 전체를 그린다(docs/local-render §8)
 */
import { noticeBox } from './comment-ui';
import { t } from './i18n';
import { MDF_ATTR } from './prose-markup';
import type { PrRef } from './github-api';

/** GitHub rich diff가 렌더링하는 원문 한쪽의 최대 바이트 수(UTF-8) */
export const GITHUB_RICH_MAX_BYTES = 512_000;
/**
 * 렌더링 본문 글자 수가 이보다 적으면 원문을 받아 보지 않는다 — 512,000바이트를 렌더링하면 한글만으로도 10만 자 안팎이 나온다.
 * 글이 적고 문법·주소가 많은 문서는 이 아래일 수 있어, 끝 글자가 U+FFFD(글자 가운데서 끊김)여도 받아 본다
 */
export const MIN_CHECK_TEXT = 50_000;

/** UTF-8 바이트 수 — 큰 문서마다 TextEncoder로 복사본을 만들지 않는다 */
export function utf8Length(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

/** 옛·새 원문 중 하나라도 GitHub 렌더링 한도를 넘는가(없는 쪽은 null — 추가·삭제된 파일) */
export function exceedsRichLimit(texts: ReadonlyArray<string | null>): boolean {
  return texts.some((s) => s !== null && s.length > GITHUB_RICH_MAX_BYTES / 4 && utf8Length(s) > GITHUB_RICH_MAX_BYTES);
}

const seen = new WeakMap<Element, boolean>();

/** 렌더링 본문만 보고 잘렸을 수 있는가 — 원문 요청을 큰 문서에만 보내려는 거름망. 본문마다 한 번만 센다(큰 본문의 글자 읽기는 무겁다) */
export function mayBeTruncated(body: Element): boolean {
  let may = seen.get(body);
  if (may === undefined) {
    const text = (body.textContent ?? '').trimEnd();
    may = text.length >= MIN_CHECK_TEXT || text.endsWith('\uFFFD');
    seen.set(body, may);
  }
  return may;
}

export type Truncation = 'checking' | 'truncated' | 'whole';

/**
 * 파일마다 원문 크기를 한 번 본다 — 원문은 코멘트·로컬 렌더링과 같은 캐시(pr-cache)로 받는다. 끝나면 `onSettled`로 다시 훑게 한다.
 * 원문을 못 받으면 `whole`로 친다(지금 동작 그대로 — GitHub 렌더링을 보여 준다)
 */
export class TruncationCheck {
  private readonly results = new Map<string, Truncation>();

  constructor(
    private readonly onSettled: () => void,
    private readonly load: (pr: PrRef, path: string) => Promise<ReadonlyArray<string | null>>,
  ) {}

  state(key: string, pr: PrRef, path: string): Truncation {
    const known = this.results.get(key);
    if (known) return known;
    this.results.set(key, 'checking');
    this.load(pr, path).then(
      (texts) => this.settle(key, exceedsRichLimit(texts) ? 'truncated' : 'whole'),
      (error) => {
        console.warn('[github-md-diff]', path, error);
        this.settle(key, 'whole');
      },
    );
    return 'checking';
  }

  private settle(key: string, result: Truncation): void {
    this.results.set(key, result);
    this.onSettled();
  }
}

const NOTE = 'rich-truncated';

/**
 * 잘린 GitHub 렌더링을 그대로 보여 줄 때(엔진으로도 못 그림) 본문 맨 위에 그렇다고 알린다 — "변경 없음" 안내 대신.
 * 확장이 넣은 상자(MDF_ATTR)라 바뀐 표시·블록으로 세지 않는다
 */
export function noteTruncated(body: HTMLElement, showSource: () => void): void {
  if (body.querySelector(`:scope > [${MDF_ATTR}="${NOTE}"]`)) return;
  const box = noticeBox(body.ownerDocument, t('richTruncated'), t('showSource'), showSource);
  box.setAttribute(MDF_ATTR, NOTE);
  body.prepend(box);
}
