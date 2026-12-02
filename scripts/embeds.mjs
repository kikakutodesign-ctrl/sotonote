// SNS 埋め込み（Notion の「SNS埋め込み」）。1行に1件、「URL」または「URL｜発信者」。
// 載せてよいのは、事例の当事者（企業・デザイナー・発注者・作り手）の公式アカウントの公開投稿だけ。
// その判断は人が行う（候補を出し、代表が承認したものだけを Notion に入れる）。ここでは形を確かめるだけ。
// 対応しているのは下の5つ。それ以外の URL や形の崩れた URL は捨てる（表示しない）。
// 表示はクリックで読み込む（それまで SNS 側には何も送らない）。

export const EMBED_PLATFORMS = {
  instagram: 'Instagram',
  youtube: 'YouTube',
  x: 'X',
  vimeo: 'Vimeo',
  linkedin: 'LinkedIn',
};

/** 1つの事例に出す上限 */
export const MAX_EMBEDS = 3;

const host = (u) => u.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.)/, '');

/**
 * URL を調べ、対応する SNS なら { platform, id, url（正規化した元投稿の URL） } を返す。対応外は null。
 * 埋め込み先の URL は表示側で id から組み立てるので、ここで受け取った文字列をそのまま使うことはない。
 */
export function parseEmbedUrl(raw) {
  let u;
  try {
    u = new URL(String(raw ?? '').trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const h = host(u);
  const path = u.pathname;
  let m;

  if (h === 'instagram.com' && (m = path.match(/^\/(?:[A-Za-z0-9._]+\/)?(p|reel|tv)\/([A-Za-z0-9_-]{5,40})\/?$/))) {
    const kind = m[1] === 'tv' ? 'p' : m[1];
    return { platform: 'instagram', id: m[2], kind, url: `https://www.instagram.com/${kind}/${m[2]}/` };
  }

  if (h === 'youtube.com' || h === 'youtu.be' || h === 'youtube-nocookie.com') {
    let id = null;
    if (h === 'youtu.be') id = path.slice(1).split('/')[0];
    else if (path === '/watch') id = u.searchParams.get('v');
    else if ((m = path.match(/^\/(?:shorts|embed|live)\/([^/]+)/))) id = m[1];
    if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) return { platform: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}` };
    return null;
  }

  if ((h === 'x.com' || h === 'twitter.com') && (m = path.match(/^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})\/?$/))) {
    return { platform: 'x', id: m[2], user: m[1], url: `https://x.com/${m[1]}/status/${m[2]}` };
  }

  if (h === 'vimeo.com' && (m = path.match(/^\/(\d{5,12})(?:\/([0-9a-f]{6,20}))?\/?$/))) {
    return { platform: 'vimeo', id: m[1], hash: m[2] || '', url: `https://vimeo.com/${m[1]}${m[2] ? `/${m[2]}` : ''}` };
  }
  if (h === 'player.vimeo.com' && (m = path.match(/^\/video\/(\d{5,12})\/?$/))) {
    const hash = u.searchParams.get('h') || '';
    return { platform: 'vimeo', id: m[1], hash: /^[0-9a-f]{6,20}$/.test(hash) ? hash : '', url: `https://vimeo.com/${m[1]}` };
  }

  if (h === 'linkedin.com') {
    const urn = path.match(/urn:li:(activity|share|ugcPost):(\d{15,25})/) || path.match(/-(activity|share|ugcPost)-(\d{15,25})-/);
    if (urn) {
      const urnStr = `urn:li:${urn[1]}:${urn[2]}`;
      return { platform: 'linkedin', id: urnStr, url: `https://www.linkedin.com/feed/update/${urnStr}/` };
    }
    return null;
  }

  return null;
}

/** 「SNS埋め込み」の文字を [{ platform, id, url, by }] にする。重複と対応外は捨て、上限で切る */
export function parseEmbeds(text, { onSkip } = {}) {
  const out = [];
  const seen = new Set();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const i = t.indexOf('｜');
    const urlPart = (i < 0 ? t : t.slice(0, i)).trim();
    const by = i < 0 ? '' : t.slice(i + 1).trim().slice(0, 60);
    const e = parseEmbedUrl(urlPart);
    if (!e) {
      onSkip?.(urlPart, '対応していない URL');
      continue;
    }
    const key = `${e.platform}:${e.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (out.length >= MAX_EMBEDS) {
      onSkip?.(urlPart, `1事例${MAX_EMBEDS}件まで`);
      continue;
    }
    out.push({ ...e, by });
  }
  return out;
}

/** クリック後に読み込む iframe の src（Instagram と X は公式スクリプトを使うので null） */
export function embedFrameSrc(e) {
  switch (e.platform) {
    case 'youtube':
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(e.id)}?rel=0`;
    case 'vimeo':
      return `https://player.vimeo.com/video/${encodeURIComponent(e.id)}?dnt=1${e.hash ? `&h=${encodeURIComponent(e.hash)}` : ''}`;
    case 'linkedin':
      return `https://www.linkedin.com/embed/feed/update/${encodeURIComponent(e.id).replace(/%3A/g, ':')}`;
    default:
      return null;
  }
}
