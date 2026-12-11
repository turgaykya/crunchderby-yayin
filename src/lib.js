// Pure helpers shared by the app and the uploader.

const SUFFIX = ' #Shorts';

export function shortsTitle(t) {
  const c = Array.from(String(t || '').replace(/\s*#shorts\b/gi, '').trim());
  const max = 100 - SUFFIX.length;
  return (c.length > max ? c.slice(0, max).join('').trim() : c.join('')) + SUFFIX;
}

export function tagsOf(d) {
  const tags = (String(d || '').match(/#[\p{L}\p{N}_]+/gu) || []).map(h => h.slice(1));
  return [...new Set(tags)];
}

export function parseMeta(desc, fileName) {
  let m = {};
  try { const j = JSON.parse(desc || ''); if (j && typeof j === 'object') m = j; } catch { /* fall back */ }
  const base = String(fileName || '').replace(/\.[^.]+$/, '');
  const description = typeof m.description === 'string' ? m.description : '';
  return {
    title: typeof m.title === 'string' && m.title.trim() ? m.title : base,
    description,
    tags: Array.isArray(m.tags) ? m.tags.map(String) : tagsOf(description),
    created: typeof m.created === 'string' ? m.created : '',
  };
}

export const metaToDescription = m => JSON.stringify({
  title: m.title || '', description: m.description || '', tags: m.tags || [], created: m.created || '',
});

export const youtubeText = m => shortsTitle(m.title) + (m.description ? '\n\n' + m.description : '');
export const tiktokText = m => m.description || m.title || '';
export const isDone = p => !!p && p.yt === '1' && p.tiktok === '1';
