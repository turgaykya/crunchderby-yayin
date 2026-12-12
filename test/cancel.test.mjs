import test from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../tools/drive-cancel.mjs';

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
const env = { GDRIVE_CLIENT_ID: 'c', GDRIVE_CLIENT_SECRET: 's', GDRIVE_REFRESH_TOKEN: 'r' };
const quiet = { log() {}, error() {} };

// Drive with folders CrunchDerby(ROOT) > Onay(ONAY), Iptal(IPTAL); Onay holds a.mp4 (A) and b.mp4 (B).
function fake() {
  const calls = [];
  const f = async (url, init = {}) => {
    url = String(url); calls.push({ url, method: init.method || 'GET' });
    if (url.startsWith('https://oauth2.googleapis.com/token')) return json({ access_token: 'AT' });
    if (url.includes('/files?q=')) {
      const qd = decodeURIComponent(url);
      if (qd.includes("name = 'CrunchDerby'")) return json({ files: [{ id: 'ROOT' }] });
      if (qd.includes("name = 'Onay'")) return json({ files: [{ id: 'ONAY' }] });
      if (qd.includes("name = 'Iptal'")) return json({ files: [{ id: 'IPTAL' }] });
      if (qd.includes("'ONAY' in parents")) return json({ files: [{ id: 'A', name: 'a.mp4' }, { id: 'B', name: 'b.mp4' }] });
      return json({ files: [] });
    }
    if (init.method === 'PATCH') return json({ id: 'x' });
    return json({}, 404);
  };
  f.calls = calls; return f;
}
const moves = f => f.calls.filter(c => c.method === 'PATCH').map(c => decodeURIComponent(c.url));

test('no names exits 2', async () => {
  assert.equal(await main([], env, fake(), quiet), 2);
});
test('missing env exits 2', async () => {
  assert.equal(await main(['a.mp4'], {}, fake(), quiet), 2);
});
test('moves a named file from Onay to Iptal', async () => {
  const f = fake();
  assert.equal(await main(['a.mp4'], env, f, quiet), 0);
  const m = moves(f);
  assert.equal(m.length, 1);
  assert.ok(m[0].includes('/files/A?'));
  assert.ok(m[0].includes('addParents=IPTAL') && m[0].includes('removeParents=ONAY'));
});
test('unknown name is reported, not moved, and exits 0', async () => {
  const f = fake();
  const lines = [];
  assert.equal(await main(['yok.mp4', 'b.mp4'], env, f, { log: s => lines.push(s), error: s => lines.push(s) }), 0);
  assert.equal(moves(f).length, 1);
  assert.ok(lines.some(s => s.includes('Bulunamadı: yok.mp4')));
  assert.ok(lines.some(s => s.includes('İptal klasörüne taşındı: b.mp4')));
});
test('token failure exits 1', async () => {
  assert.equal(await main(['a.mp4'], env, async () => json({ error: 'invalid_grant' }, 400), quiet), 1);
});

test('supersededNames keeps the highest -vN of each episode', async () => {
  const { supersededNames } = await import('../tools/drive-cancel.mjs');
  const names = ['2026-12-12-yt-ogle-x.mp4', '2026-12-12-yt-ogle-x-v2.mp4', '2026-12-12-yt-ozel-y.mp4',
    '2026-12-12-yt-ozel-y-v2.mp4', '2026-12-12-yt-ozel-y-v3.mp4', '2026-12-13-yt-ogle-z.mp4'];
  assert.deepEqual(supersededNames(names).sort(),
    ['2026-12-12-yt-ogle-x.mp4', '2026-12-12-yt-ozel-y-v2.mp4', '2026-12-12-yt-ozel-y.mp4']);
});
test('--superseded moves older versions found in Onay', async () => {
  const f = fakeWith([{ id: 'A', name: 'e.mp4' }, { id: 'B', name: 'e-v2.mp4' }, { id: 'C', name: 'k.mp4' }]);
  assert.equal(await main(['--superseded'], env, f, quiet), 0);
  const m = moves(f);
  assert.equal(m.length, 1);
  assert.ok(m[0].includes('/files/A?'));
});

function fakeWith(files) {
  const calls = [];
  const f = async (url, init = {}) => {
    url = String(url); calls.push({ url, method: init.method || 'GET' });
    if (url.startsWith('https://oauth2.googleapis.com/token')) return json({ access_token: 'AT' });
    if (url.includes('/files?q=')) {
      const qd = decodeURIComponent(url);
      if (qd.includes("name = 'CrunchDerby'")) return json({ files: [{ id: 'ROOT' }] });
      if (qd.includes("name = 'Onay'")) return json({ files: [{ id: 'ONAY' }] });
      if (qd.includes("name = 'Iptal'")) return json({ files: [{ id: 'IPTAL' }] });
      if (qd.includes("'ONAY' in parents")) return json({ files });
      return json({ files: [] });
    }
    if (init.method === 'PATCH') return json({ id: 'x' });
    return json({}, 404);
  };
  f.calls = calls; return f;
}
