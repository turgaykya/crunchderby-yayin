import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { main } from '../tools/drive-upload.mjs';

const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...h } });
const env = { GDRIVE_CLIENT_ID: 'c', GDRIVE_CLIENT_SECRET: 's', GDRIVE_REFRESH_TOKEN: 'r' };
const dir = mkdtempSync(join(tmpdir(), 'cdy-'));
const mp4 = join(dir, 'kivi_01.mp4'); writeFileSync(mp4, Buffer.from([0, 0, 0, 24]));
const meta = join(dir, 'meta.json'); writeFileSync(meta, JSON.stringify({ title: 'Kivi', description: 'D #asmr', platforms: ['yt'] }));
const quiet = { log() {}, error() {} };

function fake(existing) {
  const calls = [];
  const f = async (url, init = {}) => {
    url = String(url); calls.push({ url, method: init.method || 'GET', body: init.body });
    if (url.startsWith('https://oauth2.googleapis.com/token')) return json({ access_token: 'AT' });
    if (url.includes('uploadType=resumable')) return new Response('', { status: 200, headers: { Location: 'https://up/s' } });
    if (url === 'https://up/s') return json({ id: 'VID' });
    if (url.includes('/files?q=')) {
      const qd = decodeURIComponent(url);
      if (qd.includes("name = 'kivi_01.mp4'")) return json({ files: existing ? [{ id: 'old' }] : [] });
      return json({ files: [{ id: 'FOLDER' }] });
    }
    return json({}, 404);
  };
  f.calls = calls; return f;
}

test('missing env exits 2', async () => {
  assert.equal(await main([mp4, meta], {}, fake(false), quiet), 2);
});
test('missing args exits 2', async () => {
  assert.equal(await main([], env, fake(false), quiet), 2);
});
test('uploads new file and exits 0', async () => {
  const f = fake(false);
  assert.equal(await main([mp4, meta], env, f, quiet), 0);
  const tokenCall = f.calls[0];
  assert.ok(tokenCall.body.toString().includes('grant_type=refresh_token'));
  const init = f.calls.find(c => c.url.includes('uploadType=resumable'));
  const m = JSON.parse(JSON.parse(init.body).description);
  assert.equal(m.title, 'Kivi'); assert.deepEqual(m.tags, ['asmr']); assert.ok(m.created); assert.deepEqual(m.platforms, ['yt']);
});
test('skips existing name', async () => {
  const f = fake(true);
  assert.equal(await main([mp4, meta], env, f, quiet), 0);
  assert.ok(!f.calls.some(c => c.url.includes('uploadType=resumable')));
});
test('token failure exits 1', async () => {
  const f = async () => json({ error: 'invalid_grant' }, 400);
  assert.equal(await main([mp4, meta], env, f, quiet), 1);
});

test('after uploading x-v2.mp4 the older x.mp4 moves from Onay to Iptal', async () => {
  const v2 = join(dir, 'x-v2.mp4'); writeFileSync(v2, Buffer.from([0, 0, 0, 24]));
  const calls = [];
  const f = async (url, init = {}) => {
    url = String(url); calls.push({ url, method: init.method || 'GET' });
    if (url.startsWith('https://oauth2.googleapis.com/token')) return json({ access_token: 'AT' });
    if (url.includes('uploadType=resumable')) return new Response('', { status: 200, headers: { Location: 'https://up/s' } });
    if (url === 'https://up/s') return json({ id: 'V2' });
    if (init.method === 'PATCH') return json({ id: 'x' });
    const qd = decodeURIComponent(url);
    for (const n of ['CrunchDerby', 'Onay', 'Yayinlandi', 'Iptal']) if (qd.includes(`name = '${n}'`)) return json({ files: [{ id: n.toUpperCase() }] });
    if (qd.includes("name = 'x-v2.mp4'")) return json({ files: [] });
    if (qd.includes("'ONAY' in parents")) return json({ files: [{ id: 'V1', name: 'x.mp4' }, { id: 'V2', name: 'x-v2.mp4' }, { id: 'Y', name: 'y.mp4' }] });
    return json({}, 404);
  };
  assert.equal(await main([v2, meta], env, f, quiet), 0);
  const moves = calls.filter(c => c.method === 'PATCH').map(c => decodeURIComponent(c.url));
  assert.equal(moves.length, 1);
  assert.ok(moves[0].includes('/files/V1?') && moves[0].includes('addParents=IPTAL') && moves[0].includes('removeParents=ONAY'));
});
