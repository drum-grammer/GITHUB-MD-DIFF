import { describe, expect, it, vi } from 'vitest';
import { undoAll } from '../src/apply';
import { createAutoRichState, ensureRich, richTruncated, showTruncated } from '../src/autorich';
import { insertLocalBody } from '../src/local-render';
import { proseBody } from '../src/selectors';
import { GITHUB_RICH_MAX_BYTES, MIN_CHECK_TEXT, TruncationCheck, exceedsRichLimit, mayBeTruncated, noteTruncated, utf8Length } from '../src/truncated';
import { addProse, fakeFile } from './helpers';

const PR = { owner: 'lantern', repo: 'docs', number: 7 };
const settle = () => new Promise((r) => setTimeout(r, 0));

/** 렌더링 보기가 골라진 파일 + GitHub 렌더링 본문 */
function richFile(): { file: HTMLElement; body: HTMLElement } {
  const file = fakeFile('docs/guide.md', true, 'new');
  const [src, rich] = file.querySelectorAll('button');
  src.setAttribute('aria-pressed', 'false');
  rich.setAttribute('aria-pressed', 'true');
  return { file, body: addProse(file) };
}

describe('utf8Length · exceedsRichLimit', () => {
  it('UTF-8 바이트를 센다 — 영문 1, 한글 3, 이모지(서로게이트 쌍) 4', () => {
    expect(utf8Length('abc')).toBe(3);
    expect(utf8Length('é')).toBe(2);
    expect(utf8Length('한글')).toBe(6);
    expect(utf8Length('😀')).toBe(4);
    expect(utf8Length('한글'.repeat(1000))).toBe(new TextEncoder().encode('한글'.repeat(1000)).length);
  });

  it('한쪽이라도 512,000바이트를 넘으면 잘린다 — 글자 수가 아니라 UTF-8 바이트', () => {
    expect(GITHUB_RICH_MAX_BYTES).toBe(512_000);
    expect(exceedsRichLimit(['a'.repeat(512_000), null])).toBe(false);
    expect(exceedsRichLimit(['a'.repeat(512_001), null])).toBe(true);
    expect(exceedsRichLimit([null, '가'.repeat(170_667)])).toBe(true); // 512,001바이트
    expect(exceedsRichLimit([null, '가'.repeat(170_666)])).toBe(false); // 511,998바이트
    expect(exceedsRichLimit(['짧다', '가'.repeat(171_000)])).toBe(true);
    expect(exceedsRichLimit([null, null])).toBe(false);
  });
});

describe('mayBeTruncated', () => {
  it('큰 본문이나 U+FFFD(글자 가운데서 끊김)로 끝나는 본문만 원문을 받아 본다', () => {
    const { body } = richFile();
    expect(mayBeTruncated(body)).toBe(false);
    const cut = richFile().body;
    cut.innerHTML = '<ul><li class="unchanged">The limit is set by the planner and the request takes a single \uFFFD</li></ul>\n';
    expect(mayBeTruncated(cut)).toBe(true);
    const big = richFile().body;
    big.innerHTML = `<p>${'a'.repeat(MIN_CHECK_TEXT)}</p>`;
    expect(mayBeTruncated(big)).toBe(true);
  });
});

describe('TruncationCheck', () => {
  it('파일마다 한 번 원문을 받아 판정하고, 끝나면 다시 훑게 한다', async () => {
    const onSettled = vi.fn();
    const load = vi.fn(async () => ['짧은 옛 글', 'a'.repeat(600_000)]);
    const check = new TruncationCheck(onSettled, load);
    expect(check.state('k', PR, 'docs/a.md')).toBe('checking');
    expect(check.state('k', PR, 'docs/a.md')).toBe('checking');
    await settle();
    expect(check.state('k', PR, 'docs/a.md')).toBe('truncated');
    expect(load).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('작은 원문은 whole, 원문을 못 받으면 whole(GitHub 렌더링을 그대로 둔다)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const check = new TruncationCheck(() => {}, async (_pr, path) => {
      if (path === 'bad.md') throw new Error('404');
      return ['a', 'b'];
    });
    check.state('a', PR, 'a.md');
    check.state('b', PR, 'bad.md');
    await settle();
    expect(check.state('a', PR, 'a.md')).toBe('whole');
    expect(check.state('b', PR, 'bad.md')).toBe('whole');
    warn.mockRestore();
  });
});

describe('richTruncated — 잘린 GitHub 렌더링을 숨기고 엔진으로', () => {
  it('GitHub 본문을 숨기고 렌더링 본문으로 치지 않는다 → ensureRich가 local로 엔진을 부른다', () => {
    const { file, body } = richFile();
    const state = createAutoRichState();
    expect(ensureRich(file, 'k', state, 0, true, true)).toBe('rich');
    expect(richTruncated(file, 'k', state)).toBe('local');
    expect(body.closest('.prose-diff')!.classList.contains('mdf-hidden')).toBe(true);
    expect(proseBody(file)).toBeNull();
    expect(ensureRich(file, 'k', state, 1, true, true)).toBe('local');
  });

  it('엔진이 그린 본문이 들어가면 그것이 렌더링 본문이고, 숨긴 GitHub 본문 때문에 걷히지 않는다', () => {
    const { file } = richFile();
    const state = createAutoRichState();
    richTruncated(file, 'k', state);
    const local = insertLocalBody(file, '<p class="changed" data-mdc-new="5186-5186">Lantern now syncs</p>')!;
    expect(proseBody(file)).toBe(local);
    expect(ensureRich(file, 'k', state, 2, true, true)).toBe('rich');
    expect(file.querySelector('[data-mdf-local]')).not.toBeNull();
  });

  it('엔진으로 못 그린 파일은 숨기지 않는다 — showTruncated·undoAll이 되돌린다', () => {
    const { file, body } = richFile();
    const state = createAutoRichState();
    richTruncated(file, 'k', state);
    showTruncated(file);
    expect(proseBody(file)).toBe(body);
    state.localFailed.add('k');
    expect(richTruncated(file, 'k', state)).toBe('rich');
    expect(proseBody(file)).toBe(body);

    const other = richFile();
    richTruncated(other.file, 'j', createAutoRichState());
    undoAll(document);
    expect(proseBody(other.file)).toBe(other.body);
    expect(other.file.querySelector('.mdf-hidden')).toBeNull();
  });

  it('noteTruncated — "변경 없음" 대신 잘렸다고 한 번 알린다', () => {
    const { body } = richFile();
    noteTruncated(body, () => {});
    noteTruncated(body, () => {});
    const notes = body.querySelectorAll('[data-mdf="rich-truncated"]');
    expect(notes).toHaveLength(1);
    expect(notes[0].textContent).toContain('richTruncated');
  });
});
