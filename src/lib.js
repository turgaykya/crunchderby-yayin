// Pure helpers shared by the app and the uploader.

const SUFFIX = ' #Shorts';
export const PLATFORMS = ['yt', 'tiktok'];
const KEEP_DAYS = 3; // published episodes go to Drive trash after this

export function normPlatforms(x) {
  const p = Array.isArray(x) ? PLATFORMS.filter(k => x.includes(k)) : [];
  return p.length ? p : [...PLATFORMS];
}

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
    platforms: normPlatforms(m.platforms),
  };
}

export const metaToDescription = m => JSON.stringify({
  title: m.title || '', description: m.description || '', tags: m.tags || [], created: m.created || '',
  platforms: normPlatforms(m.platforms),
});

export const youtubeText = m => shortsTitle(m.title) + (m.description ? '\n\n' + m.description : '');
export const tiktokText = m => m.description || m.title || '';
export const isDone = (p, platforms = PLATFORMS) => !!p && normPlatforms(platforms).every(k => p[k] === '1');

// A published episode is stale KEEP_DAYS after it was marked done (or a week after upload if no date).
export function isStale(props, createdTime, now = Date.now()) {
  const done = Date.parse((props && props.done) || '');
  if (!isNaN(done)) return now - done > KEEP_DAYS * 864e5;
  const c = Date.parse(createdTime || '');
  return !isNaN(c) && now - c > 7 * 864e5;
}

// Older versions among file names: "<base>.mp4" is v1, "<base>-vN.mp4" is vN; the highest of each base stays.
export function supersededNames(names) {
  const best = new Map();
  const parsed = names.map(n => {
    const m = /^(.*?)(?:-v(\d+))?\.mp4$/i.exec(n);
    const base = m ? m[1] : n, v = m && m[2] ? Number(m[2]) : 1;
    if (!best.has(base) || best.get(base) < v) best.set(base, v);
    return { n, base, v };
  });
  return parsed.filter(p => p.v < best.get(p.base)).map(p => p.n);
}
