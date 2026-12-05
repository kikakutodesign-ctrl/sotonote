// サイト共通の小さな動き。どれも「無くても読める」ものだけ（JavaScript が無ければ素の HTML のまま）。
// ・ヘッダー：スクロールで低くなる／メニュー・検索のパネル
// ・検索：ビルド時に作った索引（/search.json）を、検索を開いたときに初めて読み込む
// ・スクロールで現れる：最初に画面の外にある要素だけ
// ・保存（My Archive）：このブラウザの localStorage にだけ保存する
// ・計測：Google タグがあるときだけ。検索語などの自由入力は送らない

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    soto?: { track: typeof track; saved: typeof saved; base: string };
  }
}

const base = (document.body.dataset.base || '/').replace(/\/?$/, '/');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 計測 ---------- */
export function track(name: string, params: Record<string, string | number | boolean> = {}) {
  if (typeof window.gtag === 'function') window.gtag('event', name, params);
}
document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest<HTMLElement>('[data-track]');
  if (!el) return;
  if (el.classList.contains('case-link')) {
    track('case_click', { from: el.dataset.track || 'other', slug: el.closest<HTMLElement>('.case')?.dataset.slug || '' });
  } else {
    track(el.dataset.track!, { page: location.pathname });
  }
});
document.querySelectorAll<HTMLFormElement>('.subscribe-form').forEach((f) =>
  f.addEventListener('submit', () => track('newsletter_submit', { page: location.pathname })),
);

/* ---------- ヘッダー ---------- */
const hd = document.querySelector<HTMLElement>('[data-hd]');
const bar = document.querySelector<HTMLElement>('[data-progress]');
const article = document.querySelector<HTMLElement>('[data-article]');
let ticking = false;
function onScroll() {
  ticking = false;
  const y = scrollY;
  hd?.classList.toggle('is-compact', y > 48);
  if (bar && article) {
    const r = article.getBoundingClientRect();
    const total = r.height - innerHeight * 0.6;
    const p = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
    bar.style.setProperty('--p', p.toFixed(4));
  }
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

/* ---------- パネル（メニュー・検索） ---------- */
function openPanel(id: string) {
  const d = document.getElementById(id) as HTMLDialogElement | null;
  if (!d || d.open) return;
  d.showModal();
  if (id === 'search-panel') {
    loadIndex();
    d.querySelector<HTMLInputElement>('[data-search-input]')?.focus();
  }
}
document.addEventListener('click', (e) => {
  const t = e.target as Element;
  const opener = t.closest<HTMLElement>('[data-open]');
  if (opener) return openPanel(opener.dataset.open!);
  if (t.closest('[data-close]')) return (t.closest('dialog') as HTMLDialogElement)?.close();
  // パネルの外側（背景）を押したら閉じる
  if (t instanceof HTMLDialogElement && t.classList.contains('panel')) t.close();
});
document.addEventListener('keydown', (e) => {
  // 検索欄に文字があると、Esc は文字を消すだけでパネルが閉じないことがあるので、ここで閉じる
  if (e.key === 'Escape') {
    const open = document.querySelector<HTMLDialogElement>('dialog.panel[open]');
    if (open) { e.preventDefault(); open.close(); return; }
  }
  const tag = (e.target as HTMLElement).tagName;
  if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA|SELECT/.test(tag) && !(e.target as HTMLElement).isContentEditable) {
    e.preventDefault();
    openPanel('search-panel');
  }
});
// メニューの中のリンクを押したら閉じる（同じページ内の移動でもパネルが残らないように）
// 検索窓から移動するときは、パネルを閉じてから移る（開いたままだとページ切り替えの演出が取り消される）
document.querySelector<HTMLFormElement>('[data-search-form]')?.addEventListener('submit', (e) => {
  (e.currentTarget as HTMLElement).closest('dialog')?.close();
});
document.getElementById('search-panel')?.addEventListener('click', (e) => { if ((e.target as Element).closest('a[href]')) (e.currentTarget as HTMLDialogElement).close(); }); // 候補は後から足されるので、パネル全体で受ける
document.querySelectorAll('#menu-panel a').forEach((a) => a.addEventListener('click', () => (document.getElementById('menu-panel') as HTMLDialogElement).close()));

/* ---------- 検索 ---------- */
type Entry = { slug: string; no: string; title: string; caseName: string; countries: string[]; industries: string[]; materials: string[]; themes: string[]; schemes: string[]; text: string };
let index: Entry[] | null = null;
let loading: Promise<Entry[]> | null = null;
export function loadIndex() {
  if (index) return Promise.resolve(index);
  loading ??= fetch(`${base}search.json`).then((r) => r.json()).then((d: Entry[]) => (index = d));
  return loading;
}
const norm = (s: string) => s.normalize('NFKC').toLowerCase();
export function searchEntries(list: Entry[], q: string) {
  const words = norm(q).split(/[\s　]+/).filter(Boolean);
  if (!words.length) return [];
  return list
    .map((e) => {
      const head = norm(`${e.title} ${e.caseName}`);
      const tags = norm([...e.countries, ...e.industries, ...e.materials, ...e.themes, ...e.schemes].join(' '));
      const body = norm(e.text);
      let score = 0;
      for (const w of words) {
        const s = (head.includes(w) ? 3 : 0) + (tags.includes(w) ? 2 : 0) + (body.includes(w) ? 1 : 0);
        if (!s) return { e, score: 0 };
        score += s;
      }
      return { e, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.e);
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
function highlight(text: string, q: string) {
  let out = esc(text);
  for (const w of q.split(/[\s　]+/).filter(Boolean)) {
    const re = new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, (m) => `<mark>${m}</mark>`);
  }
  return out;
}
const sInput = document.querySelector<HTMLInputElement>('[data-search-input]');
const sList = document.querySelector<HTMLUListElement>('[data-search-results]');
const sStatus = document.querySelector<HTMLElement>('[data-search-status]');
let sTimer = 0;
sInput?.addEventListener('input', () => {
  clearTimeout(sTimer);
  sTimer = window.setTimeout(async () => {
    const q = sInput.value.trim();
    if (!q) {
      sList!.innerHTML = '';
      sStatus!.textContent = '見出し・事例名・本文の要約から探します。Enter で一覧に条件を付けて開きます。';
      return;
    }
    const hits = searchEntries(await loadIndex(), q);
    sStatus!.textContent = hits.length ? `${hits.length}件見つかりました。` : '見つかりませんでした。言葉を短くするか、別の言い方で試してください。';
    sList!.innerHTML = hits
      .slice(0, 8)
      .map((e) => `<li><a href="${base}cards/${e.slug}/" data-track="search_result"><span class="sr-no">${e.no}</span><span class="sr-t">${highlight(e.title.replace(/　+/g, ' '), q)}</span><span class="sr-m">${esc([e.countries[0], e.industries[0], e.caseName].filter(Boolean).join(' ・ '))}</span></a></li>`)
      .join('');
    track('search', { result_count: hits.length });
  }, 140);
});

/* ---------- スクロールで現れる ---------- */
export function reveal(root: ParentNode = document) {
  if (reduced || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(
    (entries) => entries.forEach((en) => {
      if (en.isIntersecting) {
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      }
    }),
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  const els = [...root.querySelectorAll<HTMLElement>('[data-reveal]')].filter((el) => !el.classList.contains('rv'));
  const counts = new Map<Element, number>();
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight && r.bottom > 0) continue; // 最初から見えているものは隠さない
    const parent = el.parentElement!;
    const i = counts.get(parent) ?? 0;
    counts.set(parent, i + 1);
    el.style.setProperty('--rv-i', String(Math.min(i, 4)));
    el.classList.add('rv');
    io.observe(el);
  }
}
reveal();

/* ---------- 保存（My Archive） ---------- */
const KEY = 'sotonote:saved';
function readSaved(): { slug: string; at: string }[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.slug === 'string') : [];
  } catch {
    return [];
  }
}
export const saved = {
  list: readSaved,
  has: (slug: string) => readSaved().some((x) => x.slug === slug),
  toggle(slug: string) {
    const list = readSaved();
    const on = !list.some((x) => x.slug === slug);
    const next = on ? [{ slug, at: new Date().toISOString() }, ...list] : list.filter((x) => x.slug !== slug);
    localStorage.setItem(KEY, JSON.stringify(next));
    document.dispatchEvent(new CustomEvent('soto:saved', { detail: { slug, on } }));
    return on;
  },
};
let storageOk = false;
try {
  localStorage.setItem('sotonote:test', '1');
  localStorage.removeItem('sotonote:test');
  storageOk = true;
} catch {
  storageOk = false;
}
export function syncSaveButtons(root: ParentNode = document) {
  if (!storageOk) return;
  const set = new Set(readSaved().map((x) => x.slug));
  root.querySelectorAll<HTMLButtonElement>('[data-save]').forEach((b) => {
    const on = set.has(b.dataset.save!);
    b.hidden = false;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? b.dataset.labelOn! : b.dataset.labelOff!);
    const t = b.querySelector('.save-text');
    if (t) t.textContent = on ? '保存済み' : '保存';
  });
}
syncSaveButtons();
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-save]');
  if (!b || !storageOk) return;
  e.preventDefault();
  const on = saved.toggle(b.dataset.save!);
  syncSaveButtons();
  if (on && !reduced) {
    b.classList.remove('is-pop');
    void b.offsetWidth;
    b.classList.add('is-pop');
  }
  track('save_case', { slug: b.dataset.save!, action: on ? 'add' : 'remove' });
});
addEventListener('storage', (e) => { if (e.key === KEY) syncSaveButtons(); });

/* ---------- 流れる帯の停止 ---------- */
document.querySelectorAll<HTMLButtonElement>('[data-ticker-toggle]').forEach((b) =>
  b.addEventListener('click', () => {
    const t = b.closest('.ticker')!;
    const paused = t.classList.toggle('is-paused');
    // 見える文字と読み上げ名をそろえる（状態は文字そのもので伝える）
    b.textContent = paused ? '再生' : '停止';
    b.setAttribute('aria-label', `${b.textContent}：流れる帯`);
  }),
);

/* ---------- 共有・コピー ---------- */
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
function flash(b: HTMLElement, msg: string) {
  const label = b.querySelector('[data-label]') ?? b;
  const prev = label.textContent;
  label.textContent = msg;
  setTimeout(() => (label.textContent = prev), 1800);
}
document.addEventListener('click', async (e) => {
  const share = (e.target as Element).closest<HTMLButtonElement>('[data-share]');
  if (share) {
    const data = { title: document.title, url: location.href.split('#')[0] };
    if (navigator.share) {
      try {
        await navigator.share(data);
        track('share', { method: 'native', page: location.pathname });
      } catch { /* 閉じただけ */ }
    } else if (await copy(data.url)) {
      flash(share, 'リンクをコピーしました');
      track('share', { method: 'copy', page: location.pathname });
    }
    return;
  }
  const c = (e.target as Element).closest<HTMLButtonElement>('[data-copy]');
  if (c && (await copy(c.dataset.copy!))) {
    flash(c, 'コピーしました');
    track('copy_question', { page: location.pathname });
  }
});

window.soto = { track, saved, base };

