import test from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../tools/drive-ls.mjs';

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
const env = { GDRIVE_CLIENT_ID: 'c', GDRIVE_CLIENT_SECRET: 's', GDRIVE_REFRESH_TOKEN: 'r' };

function fake() {
  const calls = [];
  const f = async (url, init = {}) => {
    url = String(url); calls.push(init.method || 'GET');
    if (url.startsWith('https://oauth2.googleapis.com/token')) return json({ access_token: 'AT' });
    const qd = decodeURIComponent(url);
    for (const [n, id] of [['CrunchDerby', 'ROOT'], ['Onay', 'ONAY'], ['Yayinlandi', 'YAY'], ['Iptal', 'IPTAL']])
      if (qd.includes(`name = '${n}'`)) return json({ files: [{ id }] });
    if (qd.includes("'ONAY' in parents")) return json({ files: [{ id: 'B', name: 'b.mp4', createdTime: 't2' }, { id: 'A', name: 'a.mp4', createdTime: 't1' }] });
    if (qd.includes("'YAY' in parents")) return json({ files: [{ id: 'C', name: 'c.mp4' }] });
    return json({ files: [] });
  };
  f.calls = calls; return f;
}
const capture = () => { const o = { text: '', log(s) { o.text += s; }, error() {} }; return o; };

test('lists all three folders sorted by name, read-only', async () => {
  const f = fake(), out = capture();
  assert.equal(await main([], env, f, out), 0);
  const r = JSON.parse(out.text);
  assert.deepEqual(r.Onay.map(x => x.name), ['a.mp4', 'b.mp4']);
  assert.deepEqual(r.Yayinlandi.map(x => x.id), ['C']);
  assert.deepEqual(r.Iptal, []);
  assert.ok(f.calls.every(m => m === 'GET' || m === 'POST'));
  assert.equal(f.calls.filter(m => m === 'PATCH' || m === 'DELETE').length, 0);
});
test('one folder only', async () => {
  const out = capture();
  assert.equal(await main(['Yayinlandi'], env, fake(), out), 0);
  assert.deepEqual(Object.keys(JSON.parse(out.text)), ['Yayinlandi']);
});
test('unknown folder exits 2', async () => {
  assert.equal(await main(['Onayy'], env, fake(), capture()), 2);
});
test('missing env exits 2', async () => {
  assert.equal(await main([], {}, fake(), capture()), 2);
});
