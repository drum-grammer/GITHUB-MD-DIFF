import { describe, expect, it, vi } from 'vitest';
import { commentForm, fileThreadsBox, formLabel, lineLabel, placeBox, safeFragment, threadBox, type ThreadHandlers } from '../src/comment-ui';
import type { ReviewComment, ReviewThread } from '../src/github-api';

function body(html: string): HTMLElement {
  document.body.innerHTML = `<div class="prose-diff"><div><div class="markdown-body">${html}</div></div></div>`;
  return document.querySelector<HTMLElement>('.markdown-body')!;
}
const box = () => Object.assign(document.createElement('div'), { className: 'box' });

describe('placeBox', () => {
  it('목록 항목은 항목 안, 안쪽 목록 앞', () => {
    const b = body('<ul><li id="a">위<ul><li>안쪽</li></ul></li></ul>');
    const x = box();
    placeBox(b.querySelector('#a')!, b, x);
    expect(x.parentElement?.id).toBe('a');
    expect(x.nextElementSibling?.tagName).toBe('UL');
  });

  it('통째로 더하거나 지운 목록(본문 바로 아래 <ins>·<del>)의 항목도 그 항목 안, 안쪽 목록 앞 — 목록 전체 뒤로 밀리지 않는다', () => {
    for (const tag of ['ins', 'del']) {
      const b = body(`<${tag}><ul><li>하나</li><li id="a">둘<ul><li>안쪽</li></ul></li><li>셋</li></ul></${tag}><p>뒤</p>`);
      const x = box();
      placeBox(b.querySelector('#a')!, b, x);
      expect(x.parentElement?.id).toBe('a');
      expect(x.nextElementSibling?.tagName).toBe('UL');
    }
  });

  it('고친 목록 안에서 더하거나 지운 항목(li.added·li.removed — 줄 긋기 등 모양이 붙는다)은 항목 밖', () => {
    const b = body('<div class="changed"><ul><li>그대로</li><li class="removed" id="a">지움</li><li>그대로</li></ul></div>');
    const x = box();
    placeBox(b.querySelector('#a')!, b, x);
    expect(x.parentElement?.id).not.toBe('a');
    expect(x.previousElementSibling?.id).toBe('a');
  });

  it('지운 항목 안의 안쪽 목록 항목도 밖(통째로 지운 목록 안이어도)', () => {
    const b = body('<del><ul><li class="removed">밖<ul><li id="a">안</li></ul></li></ul></del>');
    const x = box();
    placeBox(b.querySelector('#a')!, b, x);
    expect(b.querySelector('#a')!.contains(x)).toBe(false);
  });

  it('표 행은 표(합친 표면 그 묶음) 뒤', () => {
    const b = body('<div data-mdf="table"><table><tr id="r"><td>x</td></tr></table></div><p>뒤</p>');
    const x = box();
    placeBox(b.querySelector('#r')!, b, x);
    expect(x.previousElementSibling?.getAttribute('data-mdf')).toBe('table');
  });

  it('지운 블록(<del>) 안이면 밖으로 나가고, 이미 붙은 상자가 있으면 그 뒤', () => {
    const b = body('<del><p id="p">지움</p></del><p>뒤</p>');
    const first = box();
    first.setAttribute('data-mdf', 'thread');
    placeBox(b.querySelector('#p')!, b, first);
    const second = box();
    placeBox(b.querySelector('#p')!, b, second);
    expect(first.previousElementSibling?.tagName).toBe('DEL');
    expect(second.previousElementSibling).toBe(first);
  });
});

describe('safeFragment', () => {
  it('스크립트·이벤트 속성·javascript: 주소를 뺀다', () => {
    const div = document.createElement('div');
    div.append(safeFragment(document, '<p onclick="x()">글<script>bad()</script><a href="javascript:x()">링크</a><a href="https://a.b">안전</a></p>'));
    expect(div.innerHTML).toBe('<p>글<a>링크</a><a href="https://a.b">안전</a></p>');
  });
});

describe('commentForm', () => {
  const opt = { label: 'commentOnLine:R3', pendingReview: false, singleLabel: 'commentSingle' };
  const actions = (f: HTMLElement) => [...f.querySelectorAll<HTMLButtonElement>('.mdf-comment-actions > button')];
  const type = (f: HTMLElement, text: string) => {
    const area = f.querySelector('textarea')!;
    area.value = text;
    area.dispatchEvent(new Event('input'));
    return area;
  };

  it('바로 올리기와 리뷰 시작 — 빈 글은 보내지 않는다', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const f = commentForm(document, opt, { onSubmit, onCancel: vi.fn() });
    const [, single, review] = actions(f);
    single.click();
    expect(onSubmit).not.toHaveBeenCalled();
    type(f, '좋아요');
    review.click();
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith('좋아요', 'review'));
  });

  it('보류 중인 리뷰가 있으면 리뷰에 넣기만, ⌘/Ctrl+Enter도 그쪽', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const f = commentForm(document, { ...opt, pendingReview: true }, { onSubmit, onCancel: vi.fn() });
    expect(actions(f).map((b) => b.textContent)).toEqual(['cancel', 'commentReviewAdd']);
    const area = type(f, '글');
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith('글', 'review'));
  });

  it('실패하면 오류 문구를 보이고 글은 남긴다', async () => {
    const f = commentForm(document, opt, { onSubmit: vi.fn().mockRejectedValue(new Error('안 됨')), onCancel: vi.fn() });
    document.body.append(f);
    type(f, '글');
    actions(f)[1].click();
    await vi.waitFor(() => expect(f.querySelector<HTMLElement>('.mdf-comment-error')!.hidden).toBe(false));
    expect(f.querySelector('.mdf-comment-error')!.textContent).toBe('안 됨');
    expect(f.querySelector('textarea')!.value).toBe('글');
  });

  it('GitHub 상자처럼 — 머리글은 굵은 줄 표시, 글이 없으면 올리기 버튼이 꺼진다(취소는 켜짐)', () => {
    const f = commentForm(document, opt, { onSubmit: vi.fn(), onCancel: vi.fn() });
    expect(f.querySelector('.mdf-comment-head > strong.mdf-comment-label')?.textContent).toBe('commentOnLine:R3');
    const [cancel, single, review] = actions(f);
    expect([cancel.disabled, single.disabled, review.disabled]).toEqual([false, true, true]);
    type(f, '  ');
    expect(review.disabled).toBe(true);
    type(f, '글');
    expect([single.disabled, review.disabled]).toEqual([false, false]);
    type(f, '');
    expect(single.disabled).toBe(true);
  });

  it('로그인한 사람이면 머리글에 아바타, 아니면 없다', () => {
    expect(commentForm(document, opt, { onSubmit: vi.fn(), onCancel: vi.fn() }).querySelector('.mdf-avatar')).toBeNull();
    const meta = Object.assign(document.createElement('meta'), { name: 'user-login', content: 'octo cat' });
    document.head.append(meta);
    try {
      const img = commentForm(document, opt, { onSubmit: vi.fn(), onCancel: vi.fn() }).querySelector<HTMLImageElement>('.mdf-avatar')!;
      expect(img.src).toBe('https://github.com/octo%20cat.png?size=48');
      const header = Object.assign(document.createElement('img'), { className: 'avatar', alt: '@octo cat', src: 'https://avatars.githubusercontent.com/u/1?v=4' });
      document.body.append(header);
      expect(commentForm(document, opt, { onSubmit: vi.fn(), onCancel: vi.fn() }).querySelector<HTMLImageElement>('.mdf-avatar')!.src).toBe(header.src);
      header.remove();
    } finally {
      meta.remove();
    }
  });

  it('서식 도구 막대 — GitHub 순서의 버튼 10개, 누르면 고른 글에 씌우고 input을 알린다', () => {
    const f = commentForm(document, { ...opt, preview: vi.fn() }, { onSubmit: vi.fn(), onCancel: vi.fn() });
    document.body.append(f);
    const tools = [...f.querySelectorAll<HTMLButtonElement>('.mdf-md-toolbar .mdf-md-tool')];
    expect(tools.map((b) => b.getAttribute('aria-label'))).toEqual(['fmtHeading', 'fmtBold', 'fmtItalic', 'fmtQuote', 'fmtCode', 'fmtLink', 'fmtUl', 'fmtOl', 'fmtTask', 'fmtMention']);
    expect(tools.every((b) => b.querySelector('svg path'))).toBe(true);
    const area = type(f, '좋아요');
    const review = actions(f)[2];
    type(f, '');
    expect(review.disabled).toBe(true);
    area.value = '좋아요';
    area.setSelectionRange(0, 3);
    tools[1].click(); // 굵게 — input이 와서 버튼도 켜진다
    expect(area.value).toBe('**좋아요**');
    expect(review.disabled).toBe(false);
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', ctrlKey: true }));
    expect(area.value).toBe('**_좋아요_**');
    f.remove();
  });

  it('제안 버튼 — 오른쪽 줄 원문이 있으면 맨 앞에, 누르면 suggestion 블록을 넣는다(없으면 버튼도 없다)', () => {
    const f = commentForm(document, { ...opt, suggestion: '원래 줄' }, { onSubmit: vi.fn(), onCancel: vi.fn() });
    document.body.append(f);
    const tools = [...f.querySelectorAll<HTMLButtonElement>('.mdf-md-tool')];
    expect(tools.length).toBe(11);
    expect(tools[0].getAttribute('aria-label')).toBe('fmtSuggestion');
    expect(tools[0].tabIndex).toBe(0);
    const area = f.querySelector('textarea')!;
    tools[0].click();
    expect(area.value).toBe('```suggestion\n원래 줄\n```');
    expect(actions(f)[2].disabled).toBe(false);
    f.remove();
    const plain = commentForm(document, opt, { onSubmit: vi.fn(), onCancel: vi.fn() });
    expect(plain.querySelector('[aria-label="fmtSuggestion"]')).toBeNull();
  });

  it('단축키 — 맥은 ⌘만(Ctrl+E는 줄 끝 이동이라 둔다), 한글 조합 중이면 무시, 한글 자판이면 자판 위치로', () => {
    const f = commentForm(document, opt, { onSubmit: vi.fn(), onCancel: vi.fn() });
    document.body.append(f);
    const area = type(f, 'ab');
    const press = (init: KeyboardEventInit) => {
      area.setSelectionRange(0, 2);
      area.dispatchEvent(new KeyboardEvent('keydown', { cancelable: true, ...init }));
      return area.value;
    };
    const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    try {
      expect(press({ key: 'e', ctrlKey: true })).toBe('ab');
      expect(press({ key: 'b', metaKey: true, isComposing: true })).toBe('ab');
      expect(press({ key: 'ㅠ', code: 'KeyB', metaKey: true })).toBe('**ab**');
    } finally {
      platform.mockRestore();
    }
    expect(press({ key: 'b', metaKey: true })).toBe('**ab**'); // 맥이 아니면 ⌘는 무시
    f.remove();
  });

  it('도구 막대는 Tab 한 칸 — 안에서는 화살표·Home·End로 옮긴다', () => {
    const f = commentForm(document, opt, { onSubmit: vi.fn(), onCancel: vi.fn() });
    document.body.append(f);
    const tools = [...f.querySelectorAll<HTMLButtonElement>('.mdf-md-tool')];
    expect(tools.map((b) => b.tabIndex)).toEqual([0, ...Array(9).fill(-1)]);
    tools[0].focus();
    tools[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(document.activeElement).toBe(tools[9]);
    tools[9].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(tools[0]);
    expect(tools[1].getAttribute('aria-keyshortcuts')).toBe('Control+B');
    f.remove();
  });

  it('미리보기 탭에서는 도구 막대를 감춘다', () => {
    const f = commentForm(document, { ...opt, preview: vi.fn().mockResolvedValue('<p>x</p>') }, { onSubmit: vi.fn(), onCancel: vi.fn() });
    const [, show] = [...f.querySelectorAll<HTMLButtonElement>('.mdf-tab')];
    show.click();
    expect(f.querySelector<HTMLElement>('.mdf-md-toolbar')!.hidden).toBe(true);
  });
});

describe('formLabel', () => {
  it('GitHub처럼 R(바뀐 쪽)·L(원래 쪽) 줄 번호', () => {
    expect(formLabel({ side: 'right', start: 13, end: 13 })).toBe('commentOnLine:R13');
    expect(formLabel({ side: 'right', start: 13, end: 17 })).toBe('commentOnLines:R13|R17');
    expect(formLabel({ side: 'left', start: 25, end: 25 })).toBe('commentOnLine:L25');
    expect(formLabel({ subject: 'file', side: 'right', start: 0, end: 0 })).toBe('commentOnFile');
  });
});

describe('threadBox', () => {
  const thread: ReviewThread = {
    id: 'T1',
    subject: 'line',
    side: 'right',
    start: 3,
    end: 3,
    resolved: true,
    canReply: true,
    comments: [{ id: '1', author: 'me', body: '본문', bodyHTML: '<p>본문</p>', url: 'https://github.com/x', pending: true, bodyVersion: 'v', canEdit: false, canDelete: false }],
  };
  const handlers = (extra: Partial<ThreadHandlers> = {}): ThreadHandlers => ({ onReply: vi.fn(), onResolve: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(), ...extra });

  it('해결된 스레드는 접어 두고, 머리를 누르면 펼친다', () => {
    const b = threadBox(document, thread, false, handlers());
    const inner = b.querySelector<HTMLElement>('.mdf-thread-body')!;
    expect(inner.hidden).toBe(true);
    b.querySelector<HTMLButtonElement>('.mdf-thread-head')!.click();
    expect(inner.hidden).toBe(false);
    expect(b.querySelector('.mdf-pending')).not.toBeNull();
  });

  it('해결 취소 버튼은 반대 상태로 부른다', async () => {
    const onResolve = vi.fn().mockResolvedValue(undefined);
    const b = threadBox(document, thread, false, handlers({ onResolve }));
    [...b.querySelectorAll('button')].find((x) => x.textContent === 'unresolve')!.click();
    await vi.waitFor(() => expect(onResolve).toHaveBeenCalledWith(thread, false));
  });

  it('답글 상자에도 제안 버튼 — GitHub 답글 상자처럼 맨 앞, 스레드 줄 원문을 넣는다(원문이 없으면 버튼 없음)', () => {
    const suggestion = vi.fn().mockReturnValue('셋째 줄');
    const b = threadBox(document, { ...thread, resolved: false }, false, handlers({ suggestion }));
    document.body.append(b);
    const reply = () => [...b.querySelectorAll('button')].find((x) => x.textContent === 'reply')!;
    reply().click();
    expect(suggestion).toHaveBeenCalledWith(expect.objectContaining({ id: 'T1' }));
    const first = b.querySelector<HTMLButtonElement>('.mdf-md-tool')!;
    expect(first.getAttribute('aria-label')).toBe('fmtSuggestion');
    first.click();
    expect(b.querySelector('textarea')!.value).toBe('```suggestion\n셋째 줄\n```');
    b.remove();
    const plain = threadBox(document, { ...thread, resolved: false }, false, handlers());
    [...plain.querySelectorAll('button')].find((x) => x.textContent === 'reply')!.click();
    expect(plain.querySelector('[aria-label="fmtSuggestion"]')).toBeNull();
  });
});

describe('내 코멘트 편집·삭제 · 미리보기(1.3.0)', () => {
  const mine = (extra: Partial<ReviewComment> = {}): ReviewComment => ({
    id: '9', author: 'me', body: '옛 **글**', bodyHTML: '<p>옛 <strong>글</strong></p>', url: '', pending: false,
    bodyVersion: 'v9', canEdit: true, canDelete: true, ...extra,
  });
  const thread = (c: ReviewComment): ReviewThread => ({ id: 'T9', subject: 'line', side: 'right', start: 2, end: 2, resolved: false, canReply: true, comments: [c] });
  const handlers = (extra: Partial<ThreadHandlers> = {}): ThreadHandlers => ({ onReply: vi.fn(), onResolve: vi.fn(), onEdit: vi.fn().mockResolvedValue(undefined), onDelete: vi.fn().mockResolvedValue(undefined), ...extra });
  const tool = (b: HTMLElement, name: string) => [...b.querySelectorAll<HTMLButtonElement>('.mdf-comment-tools button')].find((x) => x.textContent === name);

  it('고칠 수 있는 코멘트만 편집·삭제가 보인다', () => {
    expect(tool(threadBox(document, thread(mine()), false, handlers()), 'edit')).toBeTruthy();
    const other = threadBox(document, thread(mine({ canEdit: false, canDelete: false })), false, handlers());
    expect(other.querySelector('.mdf-comment-tools')).toBeNull();
  });

  it('편집 — 원래 글(마크다운)로 열고, 저장하면 onEdit(코멘트, 새 글)', async () => {
    const h = handlers();
    const b = threadBox(document, thread(mine()), false, h);
    tool(b, 'edit')!.click();
    const area = b.querySelector<HTMLTextAreaElement>('.mdf-comment-edit textarea')!;
    expect(area.value).toBe('옛 **글**');
    expect(b.querySelector<HTMLElement>('.mdf-comment-body')!.hidden).toBe(true);
    area.value = '새 글';
    [...b.querySelectorAll<HTMLButtonElement>('.mdf-comment-edit button')].find((x) => x.textContent === 'save')!.click();
    await vi.waitFor(() => expect(h.onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: '9', bodyVersion: 'v9' }), '새 글'));
  });

  it('삭제는 두 번 눌러야 — 처음엔 확인 문구로 바뀌고 4초 뒤 되돌아간다', async () => {
    vi.useFakeTimers();
    const h = handlers();
    const b = threadBox(document, thread(mine()), false, h);
    const del = tool(b, 'delete')!;
    del.click();
    expect(del.textContent).toBe('deleteConfirm');
    expect(h.onDelete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(4100);
    expect(del.textContent).toBe('delete');
    del.click();
    del.click();
    expect(h.onDelete).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('실패하면 그 코멘트 아래에 이유를 보이고 버튼을 되살린다', async () => {
    const h = handlers({ onDelete: vi.fn().mockRejectedValue(new Error('안 됨')) });
    const b = threadBox(document, thread(mine()), false, h);
    const del = tool(b, 'delete')!;
    del.click();
    del.click();
    await vi.waitFor(() => expect(b.querySelector<HTMLElement>('.mdf-comment > .mdf-comment-error')!.hidden).toBe(false));
    expect(b.querySelector('.mdf-comment > .mdf-comment-error')!.textContent).toBe('안 됨');
    expect(del.disabled).toBe(false);
  });

  it('미리보기 탭 — GitHub가 렌더링한 HTML을 걸러 보여 주고, 빈 글이면 안내만', async () => {
    const preview = vi.fn().mockResolvedValue('<p><strong>굵게</strong><img src="x" onerror="alert(1)"></p>');
    const form = commentForm(document, { label: 'L', pendingReview: false, singleLabel: 's', preview }, { onSubmit: vi.fn(), onCancel: vi.fn() });
    const [write, show] = [...form.querySelectorAll<HTMLButtonElement>('.mdf-tab')];
    const area = form.querySelector('textarea')!;
    const pane = form.querySelector<HTMLElement>('.mdf-preview')!;
    show.click();
    expect(pane.textContent).toBe('previewEmpty');
    expect(preview).not.toHaveBeenCalled();
    write.click();
    area.value = '**굵게**';
    show.click();
    await vi.waitFor(() => expect(pane.querySelector('strong')?.textContent).toBe('굵게'));
    expect(pane.querySelector('img')?.hasAttribute('onerror')).toBe(false);
    expect(area.hidden).toBe(true);
    write.click();
    expect(area.hidden).toBe(false);
  });

  it('미리보기가 없으면 탭도 없다(이전처럼 입력란만)', () => {
    const form = commentForm(document, { label: 'L', pendingReview: false, singleLabel: 's' }, { onSubmit: vi.fn(), onCancel: vi.fn() });
    expect(form.querySelector('.mdf-tabs')).toBeNull();
  });

  it('파일 전체 스레드 — 머리는 "파일 전체", 묶음은 파일 맨 위 상자', () => {
    expect(lineLabel({ subject: 'file', side: 'right', start: 0, end: 0 })).toBe('wholeFile');
    const box = threadBox(document, { ...thread(mine()), subject: 'file', start: 0, end: 0 }, false, handlers());
    expect(box.querySelector('.mdf-thread-head')?.textContent).toContain('wholeFile');
    const wrap = fileThreadsBox(document, [box]);
    expect(wrap.getAttribute('data-mdf')).toBe('threads-file');
    expect(wrap.firstElementChild?.textContent).toBe('threadsFile');
  });
});

describe('로컬 리뷰 페이지 옵션 — buttons·showAvatar·없는 핸들러', () => {
  const opt = { label: 'commentOnLine:R3', pendingReview: false, singleLabel: 'Add comment' };
  const actions = (f: HTMLElement) => [...f.querySelectorAll<HTMLButtonElement>('.mdf-comment-actions > button')];
  const type = (f: HTMLElement, text: string) => {
    const area = f.querySelector('textarea')!;
    area.value = text;
    area.dispatchEvent(new Event('input'));
    return area;
  };
  const mine: ReviewComment = { id: 'c1', author: 'you', body: '고쳐 주세요', bodyHTML: '', url: '', pending: false, bodyVersion: '', canEdit: true, canDelete: true };
  const thread: ReviewThread = { id: 'T', subject: 'line', side: 'right', start: 4, end: 6, resolved: false, canReply: true, comments: [mine] };
  const labels = (b: HTMLElement) => [...b.querySelectorAll<HTMLButtonElement>('button')].map((x) => x.textContent);

  it("buttons 'local' — 취소와 singleLabel 주 버튼 하나, 누르면 onSubmit(글, 'single')", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const f = commentForm(document, { ...opt, buttons: 'local' }, { onSubmit, onCancel: vi.fn() });
    const all = actions(f);
    expect(all.map((b) => b.textContent)).toEqual(['cancel', 'Add comment']);
    expect(all[1].classList.contains('mdf-btn-primary')).toBe(true);
    expect(all[1].disabled).toBe(true);
    type(f, '고쳐 주세요');
    all[1].click();
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith('고쳐 주세요', 'single'));
  });

  it("buttons 'local'은 보류 중 리뷰 표시가 있어도 버튼 하나이고 ⌘/Ctrl+Enter도 single", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const f = commentForm(document, { ...opt, pendingReview: true, buttons: 'local' }, { onSubmit, onCancel: vi.fn() });
    expect(actions(f).map((b) => b.textContent)).toEqual(['cancel', 'Add comment']);
    type(f, '글').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith('글', 'single'));
  });

  it('showAvatar false면 로그인 정보가 있어도 아바타를 넣지 않는다(생략하면 지금처럼 넣는다)', () => {
    const meta = Object.assign(document.createElement('meta'), { name: 'user-login', content: 'octocat' });
    document.head.append(meta);
    try {
      expect(commentForm(document, { ...opt, showAvatar: false }, { onSubmit: vi.fn(), onCancel: vi.fn() }).querySelector('.mdf-avatar')).toBeNull();
      expect(commentForm(document, opt, { onSubmit: vi.fn(), onCancel: vi.fn() }).querySelector('.mdf-avatar')).not.toBeNull();
    } finally {
      meta.remove();
    }
  });

  it('핸들러가 없으면 그 버튼을 그리지 않는다 — 편집·삭제만 넘긴 스레드에는 답글·해결이 없다', () => {
    const b = threadBox(document, thread, false, { onEdit: vi.fn(), onDelete: vi.fn() });
    expect(labels(b)).toEqual(expect.arrayContaining(['edit', 'delete']));
    expect(labels(b)).not.toContain('reply');
    expect(labels(b)).not.toContain('resolve');
    expect(b.querySelector('.mdf-thread-body > .mdf-comment-actions')).toBeNull();
    const bare = threadBox(document, thread, false, {});
    expect(bare.querySelector('.mdf-comment-tools')).toBeNull();
    expect(bare.querySelectorAll('button')).toHaveLength(1); // 머리(접기) 버튼만
  });

  it('form 옵션은 답글 상자에 넘어간다 — 로컬이면 버튼 하나, single로 부른다', async () => {
    const onReply = vi.fn().mockResolvedValue(undefined);
    const b = threadBox(document, thread, false, { onReply, form: { buttons: 'local', showAvatar: false } });
    document.body.append(b);
    [...b.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent === 'reply')!.click();
    const form = b.querySelector<HTMLElement>('.mdf-comment-form')!;
    expect(actions(form).map((x) => x.textContent)).toEqual(['cancel', 'reply']);
    type(form, '답');
    actions(form)[1].click();
    await vi.waitFor(() => expect(onReply).toHaveBeenCalledWith(thread, '답', 'single'));
    b.remove();
  });

  it('메서드로 넘긴 핸들러도 this를 잃지 않는다', async () => {
    class Handlers {
      calls: string[] = [];
      async onResolve(th: ReviewThread, resolved: boolean): Promise<void> {
        this.calls.push(`${th.id}:${resolved}`);
      }
    }
    const h = new Handlers();
    const b = threadBox(document, thread, false, h);
    [...b.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent === 'resolve')!.click();
    await vi.waitFor(() => expect(h.calls).toEqual(['T:true']));
    expect(b.querySelector<HTMLElement>('.mdf-comment-error')!.hidden).toBe(true);
  });
});
